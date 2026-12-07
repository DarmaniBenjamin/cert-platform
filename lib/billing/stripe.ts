import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { DEFAULT_PRICE_CENTS } from "@/lib/billing/config";

/**
 * Stripe, without the Stripe SDK: a small fetch wrapper around the REST API,
 * so there is nothing extra to install.
 *
 * The keys are pasted in Admin → Billing → Stripe connection and stored in
 * SiteSetting (like the email password). STRIPE_SECRET_KEY and
 * STRIPE_WEBHOOK_SECRET in .env are only used if nothing was saved there.
 *
 * Stripe is the source of truth. Webhook events never carry the plan state
 * themselves: every event just makes us fetch the subscription from Stripe and
 * copy it into our own Subscription row (syncStripeSubscription). That makes
 * duplicate, late and out-of-order events harmless.
 */

const API = "https://api.stripe.com/v1";
const KEYS = { secretKey: "stripe.secretKey", webhookSecret: "stripe.webhookSecret" } as const;

export type StripeConfig = { secretKey: string; webhookSecret: string };

export async function getStripeConfig(): Promise<StripeConfig> {
  const rows = await prisma.siteSetting.findMany({ where: { key: { in: Object.values(KEYS) } } });
  const saved = new Map(rows.map((row) => [row.key, row.value]));
  return {
    secretKey: (saved.get(KEYS.secretKey) ?? process.env.STRIPE_SECRET_KEY ?? "").trim(),
    webhookSecret: (saved.get(KEYS.webhookSecret) ?? process.env.STRIPE_WEBHOOK_SECRET ?? "").trim(),
  };
}

/** Only the values given are changed. */
export async function saveStripeConfig(values: Partial<StripeConfig>) {
  const entries: [string, string][] = [];
  if (values.secretKey !== undefined) entries.push([KEYS.secretKey, values.secretKey]);
  if (values.webhookSecret !== undefined) entries.push([KEYS.webhookSecret, values.webhookSecret]);
  await prisma.$transaction(
    entries.map(([key, value]) => prisma.siteSetting.upsert({ where: { key }, create: { key, value }, update: { value } }))
  );
}

export function keyMode(secretKey: string): "test" | "live" | null {
  if (/^(sk|rk)_test_/.test(secretKey)) return "test";
  if (/^(sk|rk)_live_/.test(secretKey)) return "live";
  return null;
}

/** "sk_test_…a1b2": enough to recognise the key, never the whole thing. */
export function keyHint(secretKey: string) {
  if (!secretKey) return "";
  return `${secretKey.split("_").slice(0, 2).join("_")}_…${secretKey.slice(-4)}`;
}

export async function stripeReady() {
  const config = await getStripeConfig();
  return !!keyMode(config.secretKey) && !!config.webhookSecret;
}

export class StripeError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

function encode(value: unknown, prefix: string, out: string[]) {
  if (value === undefined || value === null) return;
  if (Array.isArray(value)) value.forEach((item, index) => encode(item, `${prefix}[${index}]`, out));
  else if (typeof value === "object") for (const [key, item] of Object.entries(value)) encode(item, `${prefix}[${key}]`, out);
  else out.push(`${encodeURIComponent(prefix)}=${encodeURIComponent(String(value))}`);
}

function formBody(params: Record<string, unknown> | undefined) {
  const out: string[] = [];
  for (const [key, value] of Object.entries(params ?? {})) encode(value, key, out);
  return out.join("&");
}

export async function stripeRequest<T = StripeObject>(
  method: "GET" | "POST" | "DELETE",
  path: string,
  params?: Record<string, unknown>,
  secretKey?: string
): Promise<T> {
  const key = secretKey ?? (await getStripeConfig()).secretKey;
  if (!key) throw new StripeError("Stripe isn't connected.", 0);
  const body = formBody(params);
  const response = await fetch(`${API}${path}${method !== "POST" && body ? `?${body}` : ""}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    body: method === "POST" ? body : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new StripeError(data?.error?.message ?? `Stripe answered ${response.status}.`, response.status, data?.error?.code);
  return data as T;
}

// Only the fields used here. Stripe's responses have many more.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type StripeObject = { id: string; [key: string]: any };
type Ref = string | { id: string };
type StripeSubscription = {
  id: string;
  status: string;
  customer: Ref;
  currency?: string;
  cancel_at_period_end?: boolean;
  canceled_at?: number | null;
  ended_at?: number | null;
  trial_end?: number | null;
  current_period_end?: number;
  metadata?: Record<string, string>;
  items?: { data?: { current_period_end?: number; price?: { unit_amount?: number | null; recurring?: { interval?: string } | null } }[] };
  default_payment_method?: Ref | null | { card?: { brand: string; last4: string; exp_month: number; exp_year: number } };
};

const idOf = (ref: Ref) => (typeof ref === "string" ? ref : ref.id);
const toDate = (seconds?: number | null) => (seconds ? new Date(seconds * 1000) : null);
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Does this Stripe webhook really come from Stripe? (Stripe-Signature header, HMAC-SHA256, 5 minute tolerance.) */
export function verifyWebhook(payload: string, header: string | null, secret: string) {
  if (!header || !secret) return false;
  const parts = header.split(",").map((part) => part.trim().split("="));
  const timestamp = parts.find(([key]) => key === "t")?.[1];
  const signatures = parts.filter(([key]) => key === "v1").map(([, value]) => value);
  if (!timestamp || !signatures.length) return false;
  if (!Number.isFinite(Number(timestamp)) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex"));
  return signatures.some((signature) => {
    const given = Buffer.from(signature ?? "");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

const STATUS: Record<string, string> = {
  trialing: "trialing",
  active: "active",
  past_due: "past_due",
  unpaid: "past_due",
  paused: "past_due",
  canceled: "canceled",
  incomplete_expired: "canceled",
};

/** Copy a Stripe subscription into the student's Subscription row. Returns the row, or null if it isn't ours. */
export async function syncStripeSubscription(stripeSubscriptionId: string) {
  const s = await stripeRequest<StripeSubscription>("GET", `/subscriptions/${stripeSubscriptionId}`, { expand: ["default_payment_method"] });

  let studentId = s.metadata?.studentId;
  if (!studentId) {
    studentId = (await prisma.subscription.findFirst({ where: { providerSubscriptionId: s.id }, select: { studentId: true } }))?.studentId;
  }
  if (!studentId || !(await prisma.student.findUnique({ where: { id: studentId }, select: { id: true } }))) return null;

  const existing = await prisma.subscription.findUnique({ where: { studentId } });
  const now = new Date();
  // An admin gave this student free access after the Stripe plan ended: leave that alone.
  if (existing && existing.provider !== "stripe" && existing.status === "free" && (!existing.currentPeriodEnd || existing.currentPeriodEnd > now)) return existing;
  // An older Stripe subscription must not overwrite the one the student has now.
  if (existing?.provider === "stripe" && existing.providerSubscriptionId && existing.providerSubscriptionId !== s.id && ["trialing", "active", "past_due"].includes(existing.status)) return existing;

  const status = STATUS[s.status];
  if (!status) return existing; // "incomplete": the first payment hasn't gone through yet

  const itemEnd = s.items?.data?.[0]?.current_period_end;
  const periodEnd =
    status === "canceled" ? toDate(s.ended_at) ?? now : toDate(status === "trialing" ? s.trial_end ?? s.current_period_end ?? itemEnd : s.current_period_end ?? itemEnd);
  const pm = typeof s.default_payment_method === "object" && s.default_payment_method && "card" in s.default_payment_method ? s.default_payment_method.card : undefined;
  const cancelAtEnd = !!s.cancel_at_period_end && status !== "canceled";

  const data = {
    status,
    provider: "stripe",
    providerCustomerId: idOf(s.customer),
    providerSubscriptionId: s.id,
    priceCents: s.items?.data?.[0]?.price?.unit_amount ?? existing?.priceCents ?? DEFAULT_PRICE_CENTS,
    interval: s.items?.data?.[0]?.price?.recurring?.interval === "year" ? "year" : "month",
    currency: (s.currency ?? "usd").toUpperCase(),
    trialEndsAt: toDate(s.trial_end),
    currentPeriodEnd: periodEnd,
    cancelAtPeriodEnd: cancelAtEnd,
    canceledAt: status === "canceled" ? toDate(s.ended_at ?? s.canceled_at) ?? now : cancelAtEnd ? toDate(s.canceled_at) ?? now : null,
    renewalLockedAt: null,
    ...(pm ? { cardBrand: cap(pm.brand), cardLast4: pm.last4, cardExpMonth: pm.exp_month, cardExpYear: pm.exp_year } : {}),
  };
  return prisma.subscription.upsert({ where: { studentId }, create: { studentId, ...data }, update: data });
}

async function recordInvoice(invoice: StripeObject, outcome: "paid" | "failed") {
  const raw = invoice.subscription ?? invoice.parent?.subscription_details?.subscription;
  if (!raw) return;
  const subscriptionId = idOf(raw);
  await syncStripeSubscription(subscriptionId);
  const sub = await prisma.subscription.findFirst({ where: { providerSubscriptionId: subscriptionId } });
  if (!sub) return;

  const amount = outcome === "paid" ? Number(invoice.amount_paid) : Number(invoice.amount_due);
  if (!Number.isFinite(amount) || amount <= 0) return; // the free-trial invoice is $0
  const ref = outcome === "paid" ? invoice.id : `${invoice.id}:failed:${invoice.attempt_count ?? 1}`;
  if (await prisma.payment.findFirst({ where: { providerRef: ref } })) return; // Stripe sends some events twice

  const reason = invoice.billing_reason as string | undefined;
  const unitName = sub.interval === "year" ? "year" : "month";
  await prisma.payment.create({
    data: {
      subscriptionId: sub.id,
      studentId: sub.studentId,
      amountCents: amount,
      currency: String(invoice.currency ?? "usd").toUpperCase(),
      status: outcome,
      description:
        reason === "subscription_create"
          ? `First ${unitName}`
          : reason === "subscription_update"
            ? `First ${unitName} (trial ended early)`
            : sub.interval === "year"
              ? "Yearly plan"
              : "Monthly plan",
      provider: "stripe",
      providerRef: ref,
      cardLast4: sub.cardLast4,
      failureReason: outcome === "failed" ? "The payment didn't go through." : null,
    },
  });
}

export async function handleStripeEvent(event: { type: string; data: { object: StripeObject } }) {
  const object = event.data.object;
  switch (event.type) {
    case "checkout.session.completed":
      if (object.mode === "subscription" && object.subscription) await syncStripeSubscription(idOf(object.subscription));
      break;
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await syncStripeSubscription(object.id);
      break;
    case "invoice.paid":
    case "invoice.payment_succeeded":
      await recordInvoice(object, "paid");
      break;
    case "invoice.payment_failed":
      await recordInvoice(object, "failed");
      break;
  }
}

/** After Stripe sends the student back from Checkout: confirm the session is theirs and sync now, without waiting for the webhook. */
export async function confirmCheckoutSession(studentId: string, sessionId: string) {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return false;
  const session = await stripeRequest<StripeObject>("GET", `/checkout/sessions/${sessionId}`);
  if (session.client_reference_id !== studentId || session.mode !== "subscription" || !session.subscription) return false;
  return !!(await syncStripeSubscription(idOf(session.subscription)));
}

/** Stop a Stripe subscription at once (admin ended access or gave free access). Already gone counts as done. */
export async function cancelStripeNow(stripeSubscriptionId: string) {
  try {
    await stripeRequest("DELETE", `/subscriptions/${stripeSubscriptionId}`);
  } catch (error) {
    if (error instanceof StripeError && (error.status === 404 || error.code === "resource_missing" || /cancell?ed/i.test(error.message))) return;
    throw error;
  }
}
