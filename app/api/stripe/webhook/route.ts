import { NextResponse } from "next/server";
import { getStripeConfig, handleStripeEvent, verifyWebhook } from "@/lib/billing/stripe";

/**
 * Stripe calls this address (https://YOUR-SITE/api/stripe/webhook) when a
 * payment, trial or plan changes. Only requests signed with the webhook
 * signing secret saved in Admin → Billing are accepted. Stripe retries any
 * answer that isn't 2xx, so a failure here is safe: it is tried again.
 */
export async function POST(request: Request) {
  const { webhookSecret } = await getStripeConfig();
  if (!webhookSecret) return NextResponse.json({ error: "Stripe isn't connected." }, { status: 503 });

  // The signature covers the exact bytes Stripe sent, so read the body as text and parse it only after checking.
  const payload = await request.text();
  if (!verifyWebhook(payload, request.headers.get("stripe-signature"), webhookSecret)) {
    return NextResponse.json({ error: "Bad signature." }, { status: 400 });
  }

  let event: { type?: unknown; data?: { object?: unknown } };
  try {
    event = JSON.parse(payload);
  } catch {
    return NextResponse.json({ error: "Bad payload." }, { status: 400 });
  }
  if (typeof event.type !== "string" || !event.data?.object || typeof event.data.object !== "object") {
    return NextResponse.json({ received: true });
  }

  try {
    await handleStripeEvent(event as Parameters<typeof handleStripeEvent>[0]);
  } catch (error) {
    console.error("[stripe webhook]", event.type, error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not process the event." }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
