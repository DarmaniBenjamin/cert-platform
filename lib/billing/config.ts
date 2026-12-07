import "server-only";
import { prisma } from "@/lib/prisma";

/**
 * Billing settings, edited in Admin → Billing and stored in SiteSetting.
 *
 * mode "off":  billing is not used; everyone can open everything (the site's
 *              behaviour before billing existed, and the default).
 * mode "test": free trial and monthly plan are on, but cards are test cards
 *              and no real money moves.
 * mode "stripe": same plan, but cards are collected and charged by Stripe
 *              (lib/billing/stripe.ts). Whether that is Stripe's test mode or
 *              live is decided by the kind of key saved in Admin → Billing.
 */

export type BillingMode = "off" | "test" | "stripe";

export type BillingSettings = {
  mode: BillingMode;
  /** Monthly price in cents (US dollars). */
  priceCents: number;
  currency: "USD";
  trialDays: number;
  /** Standalone labs students on the free trial can open. */
  trialLabIds: string[];
  /** Whether students can choose a yearly plan instead of monthly. */
  yearlyEnabled: boolean;
  /** Percent taken off twelve months of the monthly price (0 to 90). */
  yearlyDiscountPercent: number;
};

const KEYS = {
  mode: "billing.mode",
  priceCents: "billing.priceCents",
  trialDays: "billing.trialDays",
  trialLabIds: "billing.trialLabs",
  yearlyEnabled: "billing.yearlyEnabled",
  yearlyDiscount: "billing.yearlyDiscount",
} as const;

export const DEFAULT_PRICE_CENTS = 1999;
export const DEFAULT_TRIAL_DAYS = 7;

function parseList(value: string | undefined) {
  try {
    const list = JSON.parse(value ?? "[]");
    return Array.isArray(list) ? list.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export async function getBillingSettings(): Promise<BillingSettings> {
  const rows = await prisma.siteSetting.findMany({ where: { key: { in: Object.values(KEYS) } } });
  const saved = new Map(rows.map((row) => [row.key, row.value]));
  const savedMode = saved.get(KEYS.mode);
  const mode: BillingMode = savedMode === "test" || savedMode === "stripe" ? savedMode : "off";
  const price = Number(saved.get(KEYS.priceCents));
  const days = Number(saved.get(KEYS.trialDays));
  const discount = Number(saved.get(KEYS.yearlyDiscount));
  return {
    mode,
    priceCents: Number.isInteger(price) && price > 0 ? price : DEFAULT_PRICE_CENTS,
    currency: "USD",
    trialDays: Number.isInteger(days) && days >= 0 ? days : DEFAULT_TRIAL_DAYS,
    trialLabIds: parseList(saved.get(KEYS.trialLabIds)),
    yearlyEnabled: saved.get(KEYS.yearlyEnabled) === "true",
    yearlyDiscountPercent: Number.isInteger(discount) && discount >= 0 && discount <= 90 ? discount : 0,
  };
}

export async function saveBillingSettings(values: Partial<Omit<BillingSettings, "currency">>) {
  const entries: [string, string][] = [];
  if (values.mode !== undefined) entries.push([KEYS.mode, values.mode]);
  if (values.priceCents !== undefined) entries.push([KEYS.priceCents, String(values.priceCents)]);
  if (values.trialDays !== undefined) entries.push([KEYS.trialDays, String(values.trialDays)]);
  if (values.trialLabIds !== undefined) entries.push([KEYS.trialLabIds, JSON.stringify(values.trialLabIds)]);
  if (values.yearlyEnabled !== undefined) entries.push([KEYS.yearlyEnabled, String(values.yearlyEnabled)]);
  if (values.yearlyDiscountPercent !== undefined) entries.push([KEYS.yearlyDiscount, String(values.yearlyDiscountPercent)]);
  await prisma.$transaction(
    entries.map(([key, value]) => prisma.siteSetting.upsert({ where: { key }, create: { key, value }, update: { value } }))
  );
}
