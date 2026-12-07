import "server-only";
import type { Subscription } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getBillingSettings } from "@/lib/billing/config";
import { formatMoney, yearlyPrice, type Interval } from "@/lib/billing/money";
import { cancelStripeNow, StripeError, syncStripeSubscription } from "@/lib/billing/stripe";

/**
 * Free trial → monthly plan.
 *
 * Signing up saves a card and starts the free trial (no charge). When the
 * trial ends the card is charged for the first month, then again every month,
 * until the student cancels. Cancelling keeps access until the end of the
 * trial or paid month. A failed charge locks the full course until the
 * student updates their card, which retries the charge.
 *
 * In test mode charges happen here, the first time the student (or an admin
 * on the Billing page) is seen after the date passes. A real payment
 * provider charges on its own schedule and reports back instead.
 */

export type CardInput = { number: string; expMonth: number; expYear: number; cvc: string; name: string };
export type SavedCard = { brand: string; last4: string; expMonth: number; expYear: number; failsOnCharge: boolean };

const DAY = 24 * 60 * 60 * 1000;
const LOCK_MS = 2 * 60 * 1000;

/** Same day next month (Jan 31 → Feb 28/29), in UTC. */
export function addMonth(date: Date) {
  const next = new Date(date);
  const day = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(day, lastDay));
  return next;
}

/** Same day next year (Feb 29 → Feb 28 in other years), in UTC. */
export function addPeriod(date: Date, interval: Interval) {
  if (interval === "month") return addMonth(date);
  const next = new Date(date);
  const day = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCFullYear(next.getUTCFullYear() + 1);
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(day, lastDay));
  return next;
}

const asInterval = (value: string): Interval => (value === "year" ? "year" : "month");
const unit = (value: string) => (value === "year" ? "year" : "month");
const planName = (value: string) => (value === "year" ? "Yearly plan" : "Monthly plan");

function luhn(digits: string) {
  let sum = 0;
  for (let index = 0; index < digits.length; index++) {
    let digit = Number(digits[digits.length - 1 - index]);
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

function brandOf(digits: string) {
  if (/^4/.test(digits)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "Mastercard";
  if (/^3[47]/.test(digits)) return "American Express";
  if (/^6(011|5)/.test(digits)) return "Discover";
  return "Card";
}

/**
 * Test mode only: check a card the way a provider would. The number is used
 * here and then dropped; only the brand, last four digits and expiry are kept.
 */
export function checkTestCard(card: CardInput): { card: SavedCard } | { error: string } {
  const digits = String(card.number ?? "").replace(/[\s-]/g, "");
  if (!/^\d{13,19}$/.test(digits) || !luhn(digits)) return { error: "That card number isn't valid." };
  const month = Number(card.expMonth);
  let year = Number(card.expYear);
  if (year < 100) year += 2000;
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year)) return { error: "Enter the expiry date as MM / YY." };
  const now = new Date();
  if (year < now.getUTCFullYear() || (year === now.getUTCFullYear() && month < now.getUTCMonth() + 1)) return { error: "That card has expired." };
  if (!/^\d{3,4}$/.test(String(card.cvc ?? ""))) return { error: "Enter the 3 or 4 digit security code." };
  if (!String(card.name ?? "").trim()) return { error: "Enter the name on the card." };
  if (digits === "4000000000000002") return { error: "Your card was declined. Try another card." };
  return { card: { brand: brandOf(digits), last4: digits.slice(-4), expMonth: month, expYear: year, failsOnCharge: digits === "4000000000000341" } };
}

function cardFields(card: SavedCard) {
  return {
    cardBrand: card.brand,
    cardLast4: card.last4,
    cardExpMonth: card.expMonth,
    cardExpYear: card.expYear,
    // Test mode: remembers that this test card is the one that fails when charged.
    providerCustomerId: card.failsOnCharge ? "test:fails-on-charge" : "test:ok",
  };
}

/** Charge the saved card and record the attempt. */
async function charge(sub: Subscription, description: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  let result: { ok: true; ref: string } | { ok: false; reason: string };
  if (sub.provider !== "test") result = { ok: false, reason: "No payment provider is set up for this subscription." };
  else if (!sub.cardLast4) result = { ok: false, reason: "No card saved." };
  else if (sub.providerCustomerId === "test:fails-on-charge") result = { ok: false, reason: "Your card was declined." };
  else result = { ok: true, ref: `test_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` };

  await prisma.payment.create({
    data: {
      subscriptionId: sub.id,
      studentId: sub.studentId,
      amountCents: sub.priceCents,
      currency: sub.currency,
      status: result.ok ? "paid" : "failed",
      description,
      provider: sub.provider,
      providerRef: result.ok ? result.ref : null,
      cardLast4: sub.cardLast4,
      failureReason: result.ok ? null : result.reason,
    },
  });
  return result.ok ? { ok: true } : result;
}

/** Bring a subscription up to date: end it, charge it, or leave it. */
async function settle(sub: Subscription): Promise<Subscription> {
  const now = new Date();
  if (sub.provider === "stripe") {
    // Stripe charges on its own schedule and tells us through webhooks. If a webhook never arrived,
    // ask Stripe for the truth once the period is clearly over.
    const late = sub.currentPeriodEnd && now.getTime() - sub.currentPeriodEnd.getTime() > 10 * 60 * 1000;
    if (late && (sub.status === "trialing" || sub.status === "active") && sub.providerSubscriptionId) {
      try {
        return (await syncStripeSubscription(sub.providerSubscriptionId)) ?? sub;
      } catch {
        return sub;
      }
    }
    return sub;
  }
  if (!sub.currentPeriodEnd || sub.currentPeriodEnd > now) return sub;

  if (sub.status === "free") {
    return prisma.subscription.update({ where: { id: sub.id }, data: { status: "canceled", canceledAt: now } });
  }
  if (sub.status !== "trialing" && sub.status !== "active") return sub;
  if (sub.cancelAtPeriodEnd) {
    return prisma.subscription.update({ where: { id: sub.id }, data: { status: "canceled", cancelAtPeriodEnd: false, canceledAt: now } });
  }

  // Only one request may charge for this period.
  const claimed = await prisma.subscription.updateMany({
    where: {
      id: sub.id,
      status: sub.status,
      currentPeriodEnd: sub.currentPeriodEnd,
      OR: [{ renewalLockedAt: null }, { renewalLockedAt: { lt: new Date(now.getTime() - LOCK_MS) } }],
    },
    data: { renewalLockedAt: now },
  });
  if (claimed.count !== 1) return (await prisma.subscription.findUnique({ where: { id: sub.id } })) ?? sub;

  const result = await charge(sub, sub.status === "trialing" ? `First ${unit(sub.interval)} (after the free trial)` : planName(sub.interval));
  // A charge made late (nobody was around when it was due) starts the month now rather than back-dating it.
  const start = now.getTime() - sub.currentPeriodEnd.getTime() < DAY ? sub.currentPeriodEnd : now;
  return prisma.subscription.update({
    where: { id: sub.id },
    data: result.ok
      ? { status: "active", currentPeriodEnd: addPeriod(start, asInterval(sub.interval)), renewalLockedAt: null }
      : { status: "past_due", renewalLockedAt: null },
  });
}

export async function getSubscription(studentId: string) {
  const sub = await prisma.subscription.findUnique({ where: { studentId } });
  return sub ? settle(sub) : null;
}

/** Charge everything that is due (used by the admin Billing page). */
export async function runDueCharges() {
  const due = await prisma.subscription.findMany({
    where: { provider: { not: "stripe" }, status: { in: ["trialing", "active", "free"] }, currentPeriodEnd: { lte: new Date() } },
  });
  const counts = { charged: 0, failed: 0, ended: 0 };
  for (const sub of due) {
    const after = await settle(sub);
    if (after.status === "active" && sub.status !== "free" && !sub.cancelAtPeriodEnd) counts.charged++;
    else if (after.status === "past_due") counts.failed++;
    else if (after.status === "canceled") counts.ended++;
  }
  return counts;
}

type Outcome = { ok: true; message: string } | { ok: false; error: string };

/**
 * Save a card and start the plan. First time: the free trial starts and
 * nothing is charged. Anyone who already had a trial is charged now.
 */
export async function subscribe(studentId: string, card: SavedCard, interval: Interval = "month"): Promise<Outcome> {
  const settings = await getBillingSettings();
  if (settings.mode !== "test") return { ok: false, error: "Subscriptions are not open right now." };
  if (interval === "year" && !settings.yearlyEnabled) return { ok: false, error: "The yearly plan isn't available right now." };
  const existing = await getSubscription(studentId);
  const now = new Date();

  if (existing && ["trialing", "active", "free"].includes(existing.status)) {
    return { ok: false, error: "You already have access. Manage your plan on this page." };
  }
  if (existing?.status === "past_due") return { ok: false, error: "Update your card to retry the payment." };

  const priceCents = interval === "year" ? yearlyPrice(settings.priceCents, settings.yearlyDiscountPercent) : settings.priceCents;
  const plan = { provider: settings.mode, priceCents, interval, currency: settings.currency, ...cardFields(card) };

  if (!existing && settings.trialDays > 0) {
    const trialEndsAt = new Date(now.getTime() + settings.trialDays * DAY);
    await prisma.subscription.create({
      data: { studentId, status: "trialing", trialEndsAt, currentPeriodEnd: trialEndsAt, ...plan },
    });
    return { ok: true, message: `Your free trial has started. You won't be charged until it ends.` };
  }

  // Trial already used (or trials are turned off): charge the first month now.
  const sub = existing
    ? await prisma.subscription.update({
        where: { id: existing.id },
        data: { status: "past_due", cancelAtPeriodEnd: false, canceledAt: null, currentPeriodEnd: now, note: null, ...plan },
      })
    : await prisma.subscription.create({ data: { studentId, status: "past_due", currentPeriodEnd: now, ...plan } });
  const result = await charge(sub, `First ${unit(interval)}`);
  if (!result.ok) {
    await prisma.subscription.update({ where: { id: sub.id }, data: { status: "canceled" } });
    return { ok: false, error: `${result.reason} You have not been charged.` };
  }
  await prisma.subscription.update({ where: { id: sub.id }, data: { status: "active", currentPeriodEnd: addPeriod(now, interval) } });
  return { ok: true, message: `Payment of ${formatMoney(sub.priceCents, sub.currency)} received. You now have full access.` };
}

/** Replace the saved card. If the last payment failed, it is retried now. */
export async function updateCard(studentId: string, card: SavedCard): Promise<Outcome> {
  const sub = await getSubscription(studentId);
  if (!sub || sub.provider === "admin") return { ok: false, error: "You don't have a plan with a saved card." };
  const updated = await prisma.subscription.update({ where: { id: sub.id }, data: cardFields(card) });
  if (updated.status !== "past_due") return { ok: true, message: `Card saved: ${card.brand} ending ${card.last4}.` };

  const now = new Date();
  const result = await charge(updated, `${planName(updated.interval)} (retry)`);
  if (!result.ok) return { ok: false, error: `Card saved, but the payment failed: ${result.reason}` };
  await prisma.subscription.update({ where: { id: sub.id }, data: { status: "active", currentPeriodEnd: addPeriod(now, asInterval(sub.interval)) } });
  return { ok: true, message: `Payment of ${formatMoney(sub.priceCents, sub.currency)} received. Your access is back.` };
}

/** End the free trial early and pay for the first month now. */
export async function upgradeNow(studentId: string): Promise<Outcome> {
  const sub = await getSubscription(studentId);
  if (!sub || sub.status !== "trialing") return { ok: false, error: "You're not on a free trial." };
  const now = new Date();
  const claimed = await prisma.subscription.updateMany({
    where: { id: sub.id, status: "trialing", OR: [{ renewalLockedAt: null }, { renewalLockedAt: { lt: new Date(now.getTime() - LOCK_MS) } }] },
    data: { renewalLockedAt: now },
  });
  if (claimed.count !== 1) return { ok: false, error: "A payment is already in progress. Refresh the page in a moment." };
  const result = await charge(sub, `First ${unit(sub.interval)} (trial ended early)`);
  if (!result.ok) {
    await prisma.subscription.update({ where: { id: sub.id }, data: { renewalLockedAt: null } });
    return { ok: false, error: `${result.reason} Your trial continues; update your card and try again.` };
  }
  await prisma.subscription.update({
    where: { id: sub.id },
    data: { status: "active", trialEndsAt: now, currentPeriodEnd: addPeriod(now, asInterval(sub.interval)), cancelAtPeriodEnd: false, canceledAt: null, renewalLockedAt: null },
  });
  return { ok: true, message: `Payment of ${formatMoney(sub.priceCents, sub.currency)} received. You now have full access.` };
}

export async function cancel(studentId: string): Promise<Outcome> {
  const sub = await getSubscription(studentId);
  if (!sub) return { ok: false, error: "You don't have a plan." };
  if (sub.status === "past_due") {
    await prisma.subscription.update({ where: { id: sub.id }, data: { status: "canceled", canceledAt: new Date() } });
    return { ok: true, message: "Your plan is cancelled. You won't be charged again." };
  }
  if (sub.status !== "trialing" && sub.status !== "active") return { ok: false, error: "There is nothing to cancel." };
  await prisma.subscription.update({ where: { id: sub.id }, data: { cancelAtPeriodEnd: true, canceledAt: new Date() } });
  return { ok: true, message: "Cancelled. You keep access until the date shown, and you won't be charged again." };
}

export async function resume(studentId: string): Promise<Outcome> {
  const sub = await getSubscription(studentId);
  if (!sub || !sub.cancelAtPeriodEnd || (sub.status !== "trialing" && sub.status !== "active")) {
    return { ok: false, error: "There is no cancelled plan to restart." };
  }
  await prisma.subscription.update({ where: { id: sub.id }, data: { cancelAtPeriodEnd: false, canceledAt: null } });
  return { ok: true, message: "Your plan continues. The next charge is on the date shown." };
}

/** Stop the Stripe subscription behind a plan, if there is one, so the card is never charged again. */
async function stopStripePlan(sub: Subscription | null) {
  if (sub?.provider !== "stripe" || !sub.providerSubscriptionId) return;
  if (!["trialing", "active", "past_due"].includes(sub.status)) return;
  try {
    await cancelStripeNow(sub.providerSubscriptionId);
  } catch (error) {
    throw new Error(`Couldn't cancel the Stripe subscription (${error instanceof StripeError ? error.message : "no answer from Stripe"}). Nothing was changed; try again.`);
  }
}

/** Admin: full access without paying, until a date or with no end. Any running plan stops charging. */
export async function giveFreeAccess(studentId: string, until: Date | null, note: string) {
  const existing = await prisma.subscription.findUnique({ where: { studentId } });
  await stopStripePlan(existing);
  const data = {
    status: "free",
    currentPeriodEnd: until,
    cancelAtPeriodEnd: false,
    canceledAt: null,
    renewalLockedAt: null,
    note: note || null,
  };
  if (existing) {
    // A Stripe plan that was just stopped must not be copied back over this by a late webhook.
    const detach = existing.provider === "stripe" ? { provider: "admin", providerSubscriptionId: null } : {};
    return prisma.subscription.update({ where: { studentId }, data: { ...data, ...detach } });
  }
  const settings = await getBillingSettings();
  return prisma.subscription.create({ data: { studentId, provider: "admin", priceCents: settings.priceCents, ...data } });
}

/** Admin: end access now (free access or a plan). Nothing more is charged. */
export async function endAccessNow(studentId: string) {
  await stopStripePlan(await prisma.subscription.findUnique({ where: { studentId } }));
  return prisma.subscription.update({
    where: { studentId },
    data: { status: "canceled", cancelAtPeriodEnd: false, canceledAt: new Date(), currentPeriodEnd: new Date() },
  });
}
