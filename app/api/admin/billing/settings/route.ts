import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminGuard, getAdmin } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/admin/audit";
import { saveBillingSettings } from "@/lib/billing/config";
import { formatMoney } from "@/lib/billing/money";
import { getStripeConfig, keyMode } from "@/lib/billing/stripe";
import { findLab } from "@/lib/netsim/labs";

/**
 * Save Admin → Billing:
 * { mode: "off" | "test" | "stripe", price: "19.99", trialDays, trialLabIds: string[], freeModuleIds: string[] }
 * freeModuleIds is the complete list of modules open during the free trial.
 */
export async function PUT(request: Request) {
  const denied = await adminGuard();
  if (denied) return denied;
  const admin = (await getAdmin())!;

  const body = await request.json().catch(() => null);
  const mode = body?.mode === "test" || body?.mode === "off" || body?.mode === "stripe" ? (body.mode as "test" | "off" | "stripe") : null;
  if (!mode) return NextResponse.json({ error: "Choose whether billing is off, in test mode, or on Stripe." }, { status: 400 });
  const stripe = await getStripeConfig();
  if (mode === "stripe" && (!keyMode(stripe.secretKey) || !stripe.webhookSecret)) {
    return NextResponse.json({ error: "Save your Stripe secret key and webhook signing secret first (Stripe connection, below)." }, { status: 400 });
  }
  const modeLabel = mode === "off" ? "off" : mode === "test" ? "in test mode" : `on Stripe (${keyMode(stripe.secretKey)} keys)`;

  const price = Number(String(body?.price ?? "").replace(/[$,\s]/g, ""));
  if (!Number.isFinite(price) || price < 0.5 || price > 10_000) {
    return NextResponse.json({ error: "Monthly price: enter an amount in US dollars, like 19.99." }, { status: 400 });
  }
  const priceCents = Math.round(price * 100);

  const trialDays = Number(body?.trialDays);
  if (!Number.isInteger(trialDays) || trialDays < 0 || trialDays > 90) {
    return NextResponse.json({ error: "Free trial: enter a number of days from 0 to 90 (0 means no trial)." }, { status: 400 });
  }

  const list = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").slice(0, 1000) : []);
  const trialLabIds = [...new Set(list(body?.trialLabIds))].filter((id) => findLab(id));
  const freeModuleIds = [...new Set(list(body?.freeModuleIds))];

  await prisma.$transaction(async (tx) => {
    await tx.module.updateMany({ where: { freeInTrial: true, id: { notIn: freeModuleIds } }, data: { freeInTrial: false } });
    if (freeModuleIds.length) await tx.module.updateMany({ where: { id: { in: freeModuleIds } }, data: { freeInTrial: true } });
    await recordAudit(tx, admin, {
      action: "settings.billing",
      targetType: "settings",
      targetId: "billing",
      summary: `Billing ${modeLabel}: ${formatMoney(priceCents)} a month, ${trialDays}-day trial, ${freeModuleIds.length} free modules, ${trialLabIds.length} trial labs.`,
    });
  });
  await saveBillingSettings({ mode, priceCents, trialDays, trialLabIds });

  return NextResponse.json({
    message:
      mode === "off"
        ? "Saved. Billing is off: everyone can open everything."
        : mode === "test"
          ? "Saved. Billing is on in test mode."
          : `Saved. Billing is on with Stripe (${keyMode(stripe.secretKey)} keys).`,
  });
}
