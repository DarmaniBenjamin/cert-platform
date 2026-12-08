export const instant = false;

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";
import { accessFor, getAccess } from "@/lib/billing/access";
import { confirmCheckoutSession, getStripeConfig, keyMode } from "@/lib/billing/stripe";
import { BillingPanel, type BillingView } from "@/components/billing/billing-panel";
import { confirmCardSetup, listStripeCards, type SavedCard } from "@/lib/billing/stripe-student";
import { yearlyPrice } from "@/lib/billing/money";

export const metadata = { title: "Billing · PassPath" };

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ session_id?: string; setup_session?: string }> }) {
  const student = (await getStudent())!;
  const { session_id: checkoutSession, setup_session: setupSession } = await searchParams;
  // Back from Stripe's payment page: record the new plan now instead of waiting for Stripe's webhook.
  if (checkoutSession) await confirmCheckoutSession(student.id, checkoutSession).catch(() => false);
  // Back from Stripe's add-card page: the new card becomes the one that is charged.
  const cardAdded = setupSession ? await confirmCardSetup(student.id, setupSession).catch(() => false) : false;
  // The layout already read the plan for this request; after Stripe changed it, read it again.
  const access = checkoutSession || cardAdded ? await accessFor(student.id) : await getAccess(student.id);

  if (!access.billingOn) {
    return (
      <div className="mx-auto max-w-3xl">
        <p className="kicker">Billing</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Your plan</h1>
        <div className="mt-8 rounded-2xl border border-border bg-surface p-6">
          <h2 className="text-lg font-semibold">Everything is open</h2>
          <p className="mt-2 text-sm leading-7 text-muted">Every course, lab and exam is free to use right now. Nothing to set up.</p>
          <Link href="/dashboard/courses" className="mt-5 inline-block text-sm font-semibold text-emerald-600 dark:text-emerald-400">
            Go to your courses →
          </Link>
        </div>
      </div>
    );
  }

  const sub = access.subscription;
  const payments = sub
    ? await prisma.payment.findMany({ where: { studentId: student.id }, orderBy: { createdAt: "desc" }, take: 24 })
    : [];

  // Saved cards live on Stripe only; null = no Stripe customer yet (or Stripe couldn't be reached).
  let cards: SavedCard[] | null = null;
  let cardsError = false;
  if (access.settings.mode === "stripe" && sub?.provider === "stripe") {
    cards = await listStripeCards(student.id).catch(() => {
      cardsError = true;
      return null;
    });
  }

  const now = new Date();
  const dayMs = 24 * 60 * 60 * 1000;
  const view: BillingView = {
    stripe: access.settings.mode === "stripe",
    testMode: access.settings.mode === "test" || (access.settings.mode === "stripe" && keyMode((await getStripeConfig()).secretKey) === "test"),
    // Someone with a plan keeps the price they signed up at.
    priceCents: sub && sub.status !== "canceled" ? sub.priceCents : access.settings.priceCents,
    interval: sub?.interval === "year" ? "year" : "month",
    yearlyEnabled: access.settings.yearlyEnabled,
    monthlyPriceCents: access.settings.priceCents,
    yearlyPriceCents: yearlyPrice(access.settings.priceCents, access.settings.yearlyDiscountPercent),
    discountPercent: access.settings.yearlyDiscountPercent,
    trialDays: sub ? 0 : access.settings.trialDays,
    status: (sub?.status as BillingView["status"]) ?? "none",
    cancelAtPeriodEnd: sub?.cancelAtPeriodEnd ?? false,
    periodEnd: sub?.currentPeriodEnd?.toISOString() ?? null,
    daysLeft: sub?.currentPeriodEnd ? Math.max(0, Math.ceil((sub.currentPeriodEnd.getTime() - now.getTime()) / dayMs)) : 0,
    firstCharge: new Date(now.getTime() + access.settings.trialDays * dayMs).toISOString(),
    card: sub?.cardLast4 ? { brand: sub.cardBrand ?? "Card", last4: sub.cardLast4, expMonth: sub.cardExpMonth ?? 0, expYear: sub.cardExpYear ?? 0 } : null,
    cards,
    cardsError,
    notice: cardAdded ? "Card added. It's now the card that gets charged." : "",
    payments: payments.map((payment) => ({
      id: payment.id,
      date: payment.createdAt.toISOString(),
      amountCents: payment.amountCents,
      currency: payment.currency,
      status: payment.status,
      description: payment.description,
      cardLast4: payment.cardLast4,
      failureReason: payment.failureReason,
    })),
  };

  return (
    <div className="mx-auto max-w-3xl">
      <p className="kicker">Billing</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Your plan</h1>
      <p className="mt-2 text-sm text-muted">One plan for every course, lab and exam on PassPath.</p>
      <div className="mt-8">
        <BillingPanel view={view} />
      </div>
      <p className="mt-6 text-xs leading-6 text-muted">
        How cancelling and refunds work: <Link href="/refunds" className="underline underline-offset-2 hover:text-emerald-500">Refund Policy</Link>. Questions about a charge?{" "}
        <Link href="/contact?type=billing" className="underline underline-offset-2 hover:text-emerald-500">Contact us</Link>.
      </p>
    </div>
  );
}
