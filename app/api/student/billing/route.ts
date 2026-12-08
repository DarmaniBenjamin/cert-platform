import { NextResponse } from "next/server";
import { getStudent } from "@/lib/student-auth";
import { getBillingSettings } from "@/lib/billing/config";
import { cancel, checkTestCard, resume, subscribe, updateCard, upgradeNow, type CardInput } from "@/lib/billing/engine";
import { stripeStudentAction } from "@/lib/billing/stripe-student";
import { countAttempt, isLimited, type Rule } from "@/lib/rate-limit";

/**
 * The signed-in student's plan.
 * { action: "subscribe" | "card", interval?: "month" | "year", card: { number, expMonth, expYear, cvc, name } }
 * { action: "upgrade" | "cancel" | "resume" }
 * With billing on Stripe: { action: "checkout" | "portal" | "upgrade" | "cancel" | "resume" | "add_card", interval? } (checkout, portal and add_card answer { url }),
 *   { action: "default_card" | "remove_card", paymentMethodId }.
 */
export async function POST(request: Request) {
  const student = await getStudent();
  if (!student) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const settings = await getBillingSettings();
  if (settings.mode === "off") return NextResponse.json({ error: "Billing is not turned on." }, { status: 400 });

  const body = await request.json().catch(() => null);
  const action = typeof body?.action === "string" ? body.action : "";
  const interval = body?.interval === "year" ? "year" : "month";

  if (settings.mode === "stripe") {
    const rules: Rule[] = [{ key: `billing-stripe:${student.id}`, limit: 30, windowMs: 60 * 60 * 1000 }];
    if (isLimited(rules)) return NextResponse.json({ error: "Too many attempts. Try again in a while." }, { status: 429 });
    countAttempt(rules);
    const paymentMethodId = typeof body?.paymentMethodId === "string" ? body.paymentMethodId.slice(0, 100) : undefined;
    const result = await stripeStudentAction(request, student, settings, action, interval, paymentMethodId);
    return result.ok ? NextResponse.json({ message: result.message, url: result.url }) : NextResponse.json({ error: result.error }, { status: 400 });
  }

  if (action === "subscribe" || action === "card") {
    // Card attempts are limited so the form can't be used to test stolen card numbers.
    const rules: Rule[] = [{ key: `billing-card:${student.id}`, limit: 8, windowMs: 60 * 60 * 1000 }];
    if (isLimited(rules)) return NextResponse.json({ error: "Too many card attempts. Try again in an hour." }, { status: 429 });
    countAttempt(rules);

    const raw = body?.card ?? {};
    const card: CardInput = {
      number: String(raw.number ?? "").slice(0, 30),
      expMonth: Number(raw.expMonth),
      expYear: Number(raw.expYear),
      cvc: String(raw.cvc ?? "").slice(0, 4),
      name: String(raw.name ?? "").slice(0, 100),
    };
    const checked = checkTestCard(card);
    if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 });
    const result = action === "subscribe" ? await subscribe(student.id, checked.card, interval) : await updateCard(student.id, checked.card);
    return result.ok ? NextResponse.json({ message: result.message }) : NextResponse.json({ error: result.error }, { status: 400 });
  }

  const run = { upgrade: upgradeNow, cancel, resume }[action as "upgrade" | "cancel" | "resume"];
  if (!run) return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  const result = await run(student.id);
  return result.ok ? NextResponse.json({ message: result.message }) : NextResponse.json({ error: result.error }, { status: 400 });
}
