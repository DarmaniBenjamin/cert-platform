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
 */
export type StripeResult = { ok: true; message?: string; url?: string } | { ok: false; error: string };

const fail = (error: string): StripeResult => ({ ok: false, error });

export async function stripeStudentAction(
  request: Request,
  student: { id: string; email: string },
  settings: BillingSettings,
  action: string,
  interval: Interval = "month"
): Promise<StripeResult> {
  try {
    const sub = await getSubscription(student.id);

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
