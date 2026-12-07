import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { requireAdminPage } from "@/lib/admin-auth";
import { getBillingSettings } from "@/lib/billing/config";
import { runDueCharges } from "@/lib/billing/engine";
import { getStripeConfig, keyHint, keyMode } from "@/lib/billing/stripe";
import { getEmailSettings } from "@/lib/settings";
import { requestHost } from "@/lib/request-security";
import { LABS } from "@/lib/netsim/labs";
import { BillingAdmin } from "@/components/admin/billing-admin";

export const instant = false;

export default async function AdminBillingPage() {
  await requireAdminPage();
  const settings = await getBillingSettings();
  const stripe = await getStripeConfig();
  // The address Stripe should call: the site address saved in Admin → Settings, otherwise the one this page was opened on.
  const requestHeaders = await headers();
  const siteUrl = (await getEmailSettings()).siteUrl || `${requestHeaders.get("x-forwarded-proto")?.split(",")[0].trim() || "https"}://${requestHost(requestHeaders)}`;
  // In test mode charges happen when someone is seen; opening this page settles everyone who is due.
  if (settings.mode !== "off") await runDueCharges();

  const monthAgo = new Date();
  monthAgo.setUTCDate(monthAgo.getUTCDate() - 30);
  const [courses, subscriptions, payments, paidLast30] = await Promise.all([
    prisma.course.findMany({
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, isPublished: true, modules: { orderBy: { position: "asc" }, select: { id: true, title: true, freeInTrial: true } } },
    }),
    prisma.subscription.findMany({
      orderBy: { updatedAt: "desc" },
      include: { student: { select: { name: true, email: true } } },
    }),
    prisma.payment.findMany({ orderBy: { createdAt: "desc" }, take: 30, include: { student: { select: { email: true } } } }),
    prisma.payment.aggregate({ where: { status: "paid", createdAt: { gte: monthAgo } }, _sum: { amountCents: true } }),
  ]);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12 lg:px-10">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-500">Billing</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Free trial, monthly and yearly plans</h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-muted">
          New students save a card and get a free trial of the modules and labs you pick below. When the trial ends their card is charged
          every month until they cancel.
        </p>
        <BillingAdmin
          initial={{
            mode: settings.mode,
            price: (settings.priceCents / 100).toFixed(2),
            trialDays: settings.trialDays,
            yearlyEnabled: settings.yearlyEnabled,
            yearlyDiscount: settings.yearlyDiscountPercent,
            trialLabIds: settings.trialLabIds,
            freeModuleIds: courses.flatMap((course) => course.modules.filter((module) => module.freeInTrial).map((module) => module.id)),
          }}
          courses={courses.map((course) => ({ id: course.id, name: course.name, isPublished: course.isPublished, modules: course.modules.map(({ id, title }) => ({ id, title })) }))}
          labs={LABS.map((lab) => ({ id: lab.id, title: lab.title, level: lab.level, topic: lab.topic }))}
          stripe={{ keyMode: keyMode(stripe.secretKey), secretHint: keyHint(stripe.secretKey), webhookSaved: !!stripe.webhookSecret, webhookUrl: `${siteUrl}/api/stripe/webhook` }}
          revenue30={paidLast30._sum.amountCents ?? 0}
          subscriptions={subscriptions.map((sub) => ({
            studentId: sub.studentId,
            name: sub.student.name,
            email: sub.student.email,
            status: sub.status,
            cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
            periodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
            priceCents: sub.priceCents,
            interval: sub.interval,
            card: sub.cardLast4 ? `${sub.cardBrand ?? "Card"} ${sub.cardLast4}` : null,
            note: sub.note,
          }))}
          payments={payments.map((payment) => ({
            id: payment.id,
            date: payment.createdAt.toISOString(),
            email: payment.student.email,
            amountCents: payment.amountCents,
            currency: payment.currency,
            status: payment.status,
            description: payment.description,
            failureReason: payment.failureReason,
          }))}
        />
      </div>
    </main>
  );
}
