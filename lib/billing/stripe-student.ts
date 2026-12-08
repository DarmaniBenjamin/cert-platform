import "server-only";
import { getSubscription } from "@/lib/billing/engine";
import type { BillingSettings } from "@/lib/billing/config";
import { StripeError, stripeRequest, syncStripeSubscription, type StripeObject } from "@/lib/billing/stripe";
import { publicUrl } from "@/lib/mail";
import { yearlyPrice, type Interval } from "@/lib/billing/money";

/**
 * What a signed-in student can do when billing runs on Stripe.
 *   checkout: Stripe's own page collects the card (nothing is stored here) and starts the trial or plan
 *   portal:   Stripe's page to change the card; for a failed payment, the page to pay the open invoice
 *   upgrade / cancel / resume: change the Stripe subscription, then copy it back
 *   add_card: Stripe's page saves a new card (setup mode); confirmCardSetup makes it the default
 *   default_card / remove_card: choose which saved card is charged, or delete one
 */
export type StripeResult = { ok: true; message?: string; url?: string } | { ok: false; error: string };

const fail = (error: string): StripeResult => ({ ok: false, error });

export async function stripeStudentAction(
  request: Request,
  student: { id: string; email: string },
  settings: BillingSettings,
  action: string,
  interval: Interval = "month",
  paymentMethodId?: string
): Promise<StripeResult> {
  try {
    const sub = await getSubscription(student.id);

    if (action === "add_card" || action === "default_card" || action === "remove_card") {
      const customer = sub?.provider === "stripe" && sub.providerCustomerId?.startsWith("cus_") ? sub.providerCustomerId : null;
      if (!customer) return fail("Start a plan first: your first card is added on the payment page.");

      if (action === "add_card") {
        const base = await publicUrl(request);
        if (!base) return fail("Payments aren't ready yet. Please contact us.");
        const session = await stripeRequest<StripeObject>("POST", "/checkout/sessions", {
          mode: "setup",
          customer,
          client_reference_id: student.id,
          payment_method_types: ["card"],
          metadata: { studentId: student.id },
          success_url: `${base}/dashboard/billing?setup_session={CHECKOUT_SESSION_ID}`,
          cancel_url: `${base}/dashboard/billing`,
        });
        return session.url ? { ok: true, url: session.url as string } : fail("Couldn't open the card page. Please try again.");
      }

      if (!paymentMethodId || !/^(pm|card)_[A-Za-z0-9]+$/.test(paymentMethodId)) return fail("Choose a card.");
      // Only cards saved on this student's own Stripe customer can be changed.
      const pm = await stripeRequest<StripeObject>("GET", `/payment_methods/${paymentMethodId}`).catch(() => null);
      if (!pm || (typeof pm.customer === "string" ? pm.customer : pm.customer?.id) !== customer) return fail("That card isn't on your account.");

      if (action === "default_card") {
        await makeDefault(customer, sub?.providerSubscriptionId ?? null, sub?.status ?? "", paymentMethodId);
        return { ok: true, message: `Your ${cardName(pm)} is now the card that gets charged.` };
      }

      const renews = !!sub && ["trialing", "active", "past_due"].includes(sub.status) && !sub.cancelAtPeriodEnd;
      if (renews && (await defaultCardId(customer, sub?.providerSubscriptionId ?? null)) === paymentMethodId) {
        return fail("This card pays for your plan. Make another card the default first, or cancel the plan.");
      }
      await stripeRequest("POST", `/payment_methods/${paymentMethodId}/detach`);
      return { ok: true, message: `Your ${cardName(pm)} was removed.` };
    }

    if (action === "checkout") {
      if (sub && ["trialing", "active", "free"].includes(sub.status)) return fail("You already have access. Manage your plan on this page.");
      if (sub?.status === "past_due") return fail("Update your card to retry the payment.");
      const yearly = interval === "year";
      if (yearly && !settings.yearlyEnabled) return fail("The yearly plan isn't available right now.");
      const base = await publicUrl(request);
      if (!base) return fail("Payments aren't ready yet. Please contact us.");
      // The free trial is only for people who haven't had a plan before.
      const trialDays = !sub && settings.trialDays > 0 ? settings.trialDays : 0;
      const customer = sub?.providerCustomerId?.startsWith("cus_") ? { customer: sub.providerCustomerId } : { customer_email: student.email };
      const session = await stripeRequest<StripeObject>("POST", "/checkout/sessions", {
        mode: "subscription",
        client_reference_id: student.id,
        ...customer,
        payment_method_collection: "always",
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: yearly ? yearlyPrice(settings.priceCents, settings.yearlyDiscountPercent) : settings.priceCents,
              recurring: { interval },
              product_data: { name: yearly ? "PassPath yearly plan" : "PassPath monthly plan" },
            },
          },
        ],
        subscription_data: { metadata: { studentId: student.id }, ...(trialDays > 0 ? { trial_period_days: trialDays } : {}) },
        metadata: { studentId: student.id },
        success_url: `${base}/dashboard/billing?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${base}/dashboard/billing`,
      });
      return session.url ? { ok: true, url: session.url as string } : fail("Couldn't open the payment page. Please try again.");
    }

    if (!sub || sub.provider !== "stripe" || !sub.providerSubscriptionId) return fail("You don't have a plan to change.");
    const id = sub.providerSubscriptionId;

    if (action === "portal") {
      const customer = sub.providerCustomerId;
      if (!customer) return fail("Couldn't open the card page. Please contact us.");
      if (sub.status === "past_due") {
        // Let them pay the open invoice with a new card right away.
        const invoices = await stripeRequest<{ data: { hosted_invoice_url?: string }[] }>("GET", "/invoices", { customer, status: "open", limit: 1 });
        const url = invoices.data[0]?.hosted_invoice_url;
        if (url) return { ok: true, url };
      }
      const base = await publicUrl(request);
      if (!base) return fail("Payments aren't ready yet. Please contact us.");
      const portal = await stripeRequest<StripeObject>("POST", "/billing_portal/sessions", { customer, return_url: `${base}/dashboard/billing` });
      return { ok: true, url: portal.url as string };
    }

    if (action === "cancel") {
      if (sub.status === "past_due") {
        await stripeRequest("DELETE", `/subscriptions/${id}`);
        await syncStripeSubscription(id);
        return { ok: true, message: "Your plan is cancelled. You won't be charged again." };
      }
      if (sub.status !== "trialing" && sub.status !== "active") return fail("There is nothing to cancel.");
      await stripeRequest("POST", `/subscriptions/${id}`, { cancel_at_period_end: true });
      await syncStripeSubscription(id);
      return { ok: true, message: "Cancelled. You keep access until the date shown, and you won't be charged again." };
    }

    if (action === "resume") {
      if (!sub.cancelAtPeriodEnd || (sub.status !== "trialing" && sub.status !== "active")) return fail("There is no cancelled plan to restart.");
      await stripeRequest("POST", `/subscriptions/${id}`, { cancel_at_period_end: false });
      await syncStripeSubscription(id);
      return { ok: true, message: "Your plan continues. The next charge is on the date shown." };
    }

    if (action === "upgrade") {
      if (sub.status !== "trialing") return fail("You're not on a free trial.");
      try {
        // error_if_incomplete: if the card is declined the trial simply carries on.
        await stripeRequest("POST", `/subscriptions/${id}`, { trial_end: "now", payment_behavior: "error_if_incomplete", proration_behavior: "none" });
      } catch (error) {
        if (error instanceof StripeError && error.status === 402) return fail("Your card was declined. Your trial continues; change your card and try again.");
        throw error;
      }
      const updated = await syncStripeSubscription(id);
      return updated?.status === "active"
        ? { ok: true, message: "Payment received. You now have full access." }
        : fail("The payment is still being processed. Refresh this page in a moment.");
    }

    return fail("Unknown action.");
  } catch (error) {
    console.error("[stripe]", error instanceof Error ? error.message : error);
    return fail("We couldn't reach the payment provider. Please try again in a moment.");
  }
}

export type SavedCard = { id: string; brand: string; last4: string; expMonth: number; expYear: number; isDefault: boolean; expired: boolean };

const cardName = (pm: StripeObject) => `${cap(String(pm.card?.brand ?? "card"))} ending ${pm.card?.last4 ?? "????"}`;
const cap = (text: string) => (text === "amex" ? "Amex" : text.charAt(0).toUpperCase() + text.slice(1));
const refId = (ref: unknown) => (typeof ref === "string" ? ref : ref && typeof ref === "object" && "id" in ref ? String((ref as { id: string }).id) : null);

/** The card Stripe charges: the subscription's own default, otherwise the customer's. */
async function defaultCardId(customer: string, subscriptionId: string | null) {
  if (subscriptionId) {
    const subscription = await stripeRequest<StripeObject>("GET", `/subscriptions/${subscriptionId}`).catch(() => null);
    const own = refId(subscription?.default_payment_method);
    if (own) return own;
  }
  const record = await stripeRequest<StripeObject>("GET", `/customers/${customer}`);
  return refId(record.invoice_settings?.default_payment_method);
}

/** Charge this card from now on: for the customer and for the running subscription. */
async function makeDefault(customer: string, subscriptionId: string | null, status: string, paymentMethodId: string) {
  await stripeRequest("POST", `/customers/${customer}`, { invoice_settings: { default_payment_method: paymentMethodId } });
  if (subscriptionId && ["trialing", "active", "past_due"].includes(status)) {
    await stripeRequest("POST", `/subscriptions/${subscriptionId}`, { default_payment_method: paymentMethodId });
    await syncStripeSubscription(subscriptionId);
  }
}

/** The student's saved cards on Stripe, default first. Null when they have no Stripe customer yet. */
export async function listStripeCards(studentId: string): Promise<SavedCard[] | null> {
  const sub = await getSubscription(studentId);
  const customer = sub?.provider === "stripe" && sub.providerCustomerId?.startsWith("cus_") ? sub.providerCustomerId : null;
  if (!customer) return null;
  const [list, defaultId] = await Promise.all([
    stripeRequest<{ data: StripeObject[] }>("GET", `/customers/${customer}/payment_methods`, { type: "card", limit: 20 }),
    defaultCardId(customer, sub?.providerSubscriptionId ?? null),
  ]);
  const now = new Date();
  return list.data
    .map((pm) => ({
      id: pm.id,
      brand: cap(String(pm.card?.brand ?? "card")),
      last4: String(pm.card?.last4 ?? ""),
      expMonth: Number(pm.card?.exp_month ?? 0),
      expYear: Number(pm.card?.exp_year ?? 0),
      isDefault: pm.id === defaultId,
      // A card works until the end of its expiry month.
      expired: new Date(Number(pm.card?.exp_year ?? 0), Number(pm.card?.exp_month ?? 0), 1) <= now,
    }))
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
}

/** Back from Stripe's add-card page: check the session is this student's, then make the new card the default. */
export async function confirmCardSetup(studentId: string, sessionId: string) {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return false;
  const session = await stripeRequest<StripeObject>("GET", `/checkout/sessions/${sessionId}`, { expand: ["setup_intent"] });
  if (session.client_reference_id !== studentId || session.mode !== "setup" || session.status !== "complete") return false;
  const paymentMethodId = refId(session.setup_intent?.payment_method);
  const sub = await getSubscription(studentId);
  const customer = refId(session.customer);
  if (!paymentMethodId || !customer || sub?.providerCustomerId !== customer) return false;
  await makeDefault(customer, sub.providerSubscriptionId ?? null, sub.status, paymentMethodId);
  return true;
}
