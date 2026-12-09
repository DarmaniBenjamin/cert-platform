"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatDate, formatMoney, TEST_CARDS, type Interval } from "@/lib/billing/money";

export type BillingView = {
  /** Cards are taken on Stripe's own pages instead of the form on this page. */
  stripe: boolean;
  testMode: boolean;
  /** Price of the student's own plan (or the monthly price when they have none). */
  priceCents: number;
  /** Billing period of the student's plan. */
  interval: Interval;
  yearlyEnabled: boolean;
  monthlyPriceCents: number;
  yearlyPriceCents: number;
  discountPercent: number;
  trialDays: number;
  status: "none" | "trialing" | "active" | "past_due" | "canceled" | "free";
  cancelAtPeriodEnd: boolean;
  periodEnd: string | null;
  /** Worked out on the server when the page loads. */
  daysLeft: number;
  firstCharge: string;
  card: { brand: string; last4: string; expMonth: number; expYear: number } | null;
  /** Stripe: the cards saved on the student's Stripe customer (null when there is none yet). */
  cards: { id: string; brand: string; last4: string; expMonth: number; expYear: number; isDefault: boolean; expired: boolean }[] | null;
  cardsError: boolean;
  /** A one-off message, such as after adding a card on Stripe's page. */
  notice: string;
  payments: { id: string; date: string; amountCents: number; currency: string; status: string; description: string; cardLast4: string | null; failureReason: string | null }[];
};

const input = "mt-1.5 w-full rounded-xl border border-border bg-background px-4 py-3 text-base outline-none transition focus:border-emerald-500 sm:text-sm";
const primary = "rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50";
const secondary = "rounded-md border border-border px-6 py-3 text-sm font-medium transition hover:border-emerald-500/40 disabled:opacity-50";

async function post(payload: Record<string, unknown>) {
  const response = await fetch("/api/student/billing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data.message as string;
}

/** Stripe mode: ask the server for a Stripe page (checkout, card, or paying an open invoice) and go there. */
function StripeButton({ action, label, className, interval, onError }: { action: "checkout" | "portal" | "add_card"; label: string; className: string; interval?: Interval; onError: (error: string) => void }) {
  const [busy, setBusy] = useState(false);

  async function go() {
    setBusy(true);
    try {
      const response = await fetch("/api/student/billing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, interval }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.url) throw new Error(data.error || "Something went wrong. Please try again.");
      window.location.assign(data.url);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <button type="button" onClick={go} disabled={busy} className={className}>
      {busy ? "Opening Stripe…" : label}
    </button>
  );
}

function Status({ error, message }: { error: string; message: string }) {
  if (error) return <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{error}</p>;
  if (message) return <p role="status" className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400">{message}</p>;
  return null;
}

function CardForm({ action, interval, submitLabel, note, onDone }: { action: "subscribe" | "card"; interval: Interval; submitLabel: string; note?: string; onDone: (message: string) => void }) {
  const [number, setNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const [month, year] = expiry.split("/").map((part) => part.trim());
    setBusy(true);
    setError("");
    try {
      const message = await post({
        action,
        interval,
        card: { number, expMonth: Number(month), expYear: Number(year), cvc: String(form.get("cvc") ?? ""), name: String(form.get("name") ?? "") },
      });
      onDone(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm font-medium">
        Name on card
        <input name="name" required autoComplete="cc-name" className={input} />
      </label>
      <label className="block text-sm font-medium">
        Card number
        <input
          required
          inputMode="numeric"
          autoComplete="cc-number"
          placeholder="1234 1234 1234 1234"
          className={input}
          value={number}
          onChange={(event) => setNumber(event.target.value.replace(/[^\d]/g, "").slice(0, 19).replace(/(\d{4})(?=\d)/g, "$1 "))}
        />
      </label>
      <div className="grid grid-cols-2 gap-4">
        <label className="block text-sm font-medium">
          Expiry
          <input
            required
            inputMode="numeric"
            autoComplete="cc-exp"
            placeholder="MM / YY"
            className={input}
            value={expiry}
            onChange={(event) => {
              const digits = event.target.value.replace(/[^\d]/g, "").slice(0, 4);
              setExpiry(digits.length > 2 ? `${digits.slice(0, 2)} / ${digits.slice(2)}` : digits);
            }}
          />
        </label>
        <label className="block text-sm font-medium">
          Security code
          <input name="cvc" required inputMode="numeric" autoComplete="cc-csc" placeholder="CVC" maxLength={4} className={input} />
        </label>
      </div>
      {note && <p className="text-xs leading-6 text-muted">{note}</p>}
      <Status error={error} message="" />
      <button type="submit" disabled={busy} className={`${primary} w-full sm:w-auto`}>
        {busy ? "Please wait…" : submitLabel}
      </button>
    </form>
  );
}

function ActionButton({
  action,
  label,
  confirm,
  className,
  extra,
  onDone,
  onError,
}: {
  action: string;
  label: string;
  confirm?: string;
  className: string;
  extra?: Record<string, unknown>;
  onDone: (message: string) => void;
  onError: (error: string) => void;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run() {
    if (confirm && !asking) {
      setAsking(true);
      return;
    }
    setBusy(true);
    try {
      onDone(await post({ action, ...extra }));
    } catch (err) {
      onError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
      setAsking(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" onClick={run} disabled={busy} className={className}>
        {busy ? "Please wait…" : asking ? confirm : label}
      </button>
      {asking && !busy && (
        <button type="button" onClick={() => setAsking(false)} className="text-xs text-muted underline">
          Keep it
        </button>
      )}
    </span>
  );
}

export function BillingPanel({ view }: { view: BillingView }) {
  const router = useRouter();
  const [message, setMessage] = useState(view.notice);
  const [error, setError] = useState("");
  const [cardOpen, setCardOpen] = useState(false);
  const [choice, setChoice] = useState<Interval>("month");
  // Someone without a plan picks monthly or yearly; someone with a plan keeps theirs.
  const signingUp = view.status === "none" || view.status === "canceled";
  const interval: Interval = signingUp ? (view.yearlyEnabled ? choice : "month") : view.interval;
  const per = interval === "year" ? "year" : "month";
  const price = formatMoney(signingUp ? (interval === "year" ? view.yearlyPriceCents : view.monthlyPriceCents) : view.priceCents);
  const periodEnd = view.periodEnd ? formatDate(view.periodEnd) : "";
  const { daysLeft } = view;

  function done(text: string) {
    setError("");
    setMessage(text);
    setCardOpen(false);
    router.refresh();
  }
  function failed(text: string) {
    setMessage("");
    setError(text);
  }

  const card = view.card ? `${view.card.brand} ending ${view.card.last4}` : "";
  const canChangeCard = view.card && (view.status === "trialing" || view.status === "active");

  let summary: { badge: string; tone: "green" | "amber" | "red" | "grey"; title: string; text: string };
  switch (view.status) {
    case "trialing":
      summary = view.cancelAtPeriodEnd
        ? { badge: "Trial cancelled", tone: "amber", title: `Free trial until ${periodEnd}`, text: "You won't be charged. The free modules and labs stay open until then." }
        : { badge: "Free trial", tone: "green", title: `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left in your free trial`, text: `On ${periodEnd} your ${card} will be charged ${price}, then every ${per}. Cancel before then and you pay nothing.` };
      break;
    case "active":
      summary = view.cancelAtPeriodEnd
        ? { badge: "Cancelled", tone: "amber", title: `Full access until ${periodEnd}`, text: "You won't be charged again." }
        : { badge: "Full access", tone: "green", title: `${price} a ${per}`, text: `Next charge: ${periodEnd}, to your ${card}.` };
      break;
    case "past_due":
      summary = { badge: "Payment failed", tone: "red", title: "Your last payment didn't go through", text: "Lessons and labs are locked. Update your card and the payment is tried again straight away." };
      break;
    case "free":
      summary = { badge: "Free access", tone: "green", title: "You have full access", text: view.periodEnd ? `Given by PassPath, until ${periodEnd}.` : "Given by PassPath, with no end date." };
      break;
    case "canceled":
      summary = { badge: "Ended", tone: "grey", title: "Your plan has ended", text: `Subscribe again for ${price} a ${per} to open every course, lab and exam.` };
      break;
    default:
      summary = view.trialDays > 0
        ? { badge: "No plan yet", tone: "grey", title: `Start your ${view.trialDays}-day free trial`, text: `The trial opens the free modules and labs. When it ends you're charged ${price} a ${per} for everything. Cancel any time before then and you pay nothing.` }
        : { badge: "No plan yet", tone: "grey", title: `${price} a ${per}`, text: "Every course, lab and exam. Cancel any time." };
  }

  const tones = {
    green: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    amber: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
    red: "bg-red-500/10 text-red-600 dark:text-red-400",
    grey: "bg-surface-secondary text-muted",
  };

  return (
    <div className="space-y-5">
      {view.testMode && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm leading-6 text-amber-800 dark:text-amber-300">
          <strong>Test mode:</strong> no real money is charged. Use card <span className="whitespace-nowrap font-mono">{TEST_CARDS.works}</span> with any future
          expiry and any security code. <span className="whitespace-nowrap font-mono">{TEST_CARDS.declined}</span> is declined;{" "}
          <span className="whitespace-nowrap font-mono">{TEST_CARDS.failsLater}</span> is accepted but fails when charged.
        </div>
      )}

      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${tones[summary.tone]}`}>{summary.badge}</span>
        <h2 className="mt-4 text-xl font-semibold tracking-tight">{summary.title}</h2>
        <p className="mt-2 text-sm leading-7 text-muted">{summary.text}</p>
        {card && view.status !== "none" && view.status !== "canceled" && view.status !== "free" && (
          <p className="mt-3 text-xs text-muted">
            Card: {card} · expires {String(view.card!.expMonth).padStart(2, "0")}/{String(view.card!.expYear).slice(-2)}
          </p>
        )}

        <div className="mt-5 space-y-3">
          <Status error={error} message={message} />
        </div>

        {(view.status === "trialing" || view.status === "active") && (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {view.status === "trialing" && !view.cancelAtPeriodEnd && (
              <ActionButton action="upgrade" label={`Get full access now · ${price}`} confirm={`Charge ${price} now`} className={primary} onDone={done} onError={failed} />
            )}
            {view.cancelAtPeriodEnd ? (
              <ActionButton action="resume" label={view.status === "trialing" ? "Keep my trial and plan" : "Keep my plan"} className={primary} onDone={done} onError={failed} />
            ) : (
              <ActionButton
                action="cancel"
                label={view.status === "trialing" ? "Cancel trial" : "Cancel plan"}
                confirm="Yes, cancel"
                className={secondary}
                onDone={done}
                onError={failed}
              />
            )}
            {canChangeCard && !cardOpen && view.stripe && !view.cards && (
              <StripeButton action="portal" label="Change card" className="text-sm font-medium text-emerald-600 hover:text-emerald-500 disabled:opacity-50 dark:text-emerald-400" onError={failed} />
            )}
            {canChangeCard && !cardOpen && !view.stripe && (
              <button type="button" onClick={() => setCardOpen(true)} className="text-sm font-medium text-emerald-600 hover:text-emerald-500 dark:text-emerald-400">
                Change card
              </button>
            )}
          </div>
        )}

        {view.status === "past_due" && (
          <div className="mt-6 flex flex-wrap gap-3">
            <ActionButton action="cancel" label="Cancel plan instead" confirm="Yes, cancel" className={secondary} onDone={done} onError={failed} />
          </div>
        )}
      </section>

      {(view.status === "none" || view.status === "canceled") && (
        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <h3 className="text-base font-semibold">Card details</h3>
          <p className="mt-1 text-sm text-muted">
            {view.status === "none" && view.trialDays > 0
              ? `Nothing is charged today. ${price} on ${formatDate(view.firstCharge)}, then every ${per}.`
              : `${price} is charged today, then every ${per}.`}
          </p>
          {view.yearlyEnabled && (
            <div className="mt-5 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Billing period">
              {(
                [
                  ["month", "Monthly", formatMoney(view.monthlyPriceCents), "a month", ""],
                  ["year", "Yearly", formatMoney(view.yearlyPriceCents), "a year", view.discountPercent > 0 ? `Save ${view.discountPercent}%` : ""],
                ] as const
              ).map(([value, label, amount, unit, badge]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={interval === value}
                  onClick={() => setChoice(value)}
                  className={`rounded-xl border p-4 text-left transition ${interval === value ? "border-emerald-500 bg-emerald-500/5" : "border-border hover:border-emerald-500/40"}`}
                >
                  <span className="flex items-center justify-between gap-2 text-sm font-semibold">
                    {label}
                    {badge && <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[0.6875rem] text-emerald-600 dark:text-emerald-400">{badge}</span>}
                  </span>
                  <span className="mt-1 block text-lg font-semibold">
                    {amount} <span className="text-xs font-normal text-muted">{unit}</span>
                  </span>
                  {value === "year" && <span className="mt-1 block text-xs text-muted">{formatMoney(Math.round(view.yearlyPriceCents / 12))} a month</span>}
                </button>
              ))}
            </div>
          )}
          <div className="mt-5">
            {view.stripe ? (
              <div className="space-y-4">
                <StripeButton
                  action="checkout"
                  interval={interval}
                  label={view.status === "none" && view.trialDays > 0 ? "Start free trial" : `Subscribe · ${price} a ${per}`}
                  className={`${primary} w-full sm:w-auto`}
                  onError={failed}
                />
                <p className="text-xs leading-6 text-muted">You&apos;ll enter your card on Stripe&apos;s secure page. Cancel any time from this page. Your card number is never stored on PassPath.</p>
              </div>
            ) : (
              <CardForm
                action="subscribe"
                interval={interval}
                submitLabel={view.status === "none" && view.trialDays > 0 ? "Start free trial" : `Subscribe · ${price} a ${per}`}
                note="Cancel any time from this page. Your card number is never stored on PassPath."
                onDone={done}
              />
            )}
          </div>
        </section>
      )}

      {view.stripe && view.status === "past_due" && (
        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <h3 className="text-base font-semibold">Update your card</h3>
          <p className="mt-1 text-sm text-muted">You&apos;ll pay the unpaid amount on Stripe&apos;s secure page, and your access comes back.</p>
          <div className="mt-5">
            <StripeButton action="portal" label={`Update card and pay ${price}`} className={primary} onError={failed} />
          </div>
        </section>
      )}

      {view.stripe && (view.cards || view.cardsError) && (
        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold">Payment methods</h3>
              <p className="mt-1 text-sm text-muted">The default card is the one charged for your plan.</p>
            </div>
            {view.cards && (
              <StripeButton action="add_card" label="+ Add a card" className="rounded-md border border-border px-4 py-2 text-sm font-medium transition hover:border-emerald-500/40 disabled:opacity-50" onError={failed} />
            )}
          </div>
          {view.cardsError ? (
            <p className="mt-4 text-sm text-muted">We couldn&apos;t load your cards from Stripe just now. Refresh the page to try again.</p>
          ) : view.cards && view.cards.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No cards saved.</p>
          ) : (
            <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
              {view.cards!.map((saved) => {
                const { expired } = saved;
                return (
                  <li key={saved.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3.5">
                    <span className="flex min-w-0 items-center gap-3">
                      <span aria-hidden className="flex h-8 w-12 shrink-0 items-center justify-center rounded-md border border-border bg-background text-[0.625rem] font-bold uppercase tracking-wide text-muted">
                        {saved.brand.slice(0, 4)}
                      </span>
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                          {saved.brand} ending {saved.last4}
                          {saved.isDefault && <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[0.6875rem] font-semibold text-emerald-600 dark:text-emerald-400">Default</span>}
                        </span>
                        <span className={`block text-xs ${expired ? "text-red-500" : "text-muted"}`}>
                          {expired ? "Expired" : "Expires"} {String(saved.expMonth).padStart(2, "0")}/{String(saved.expYear).slice(-2)}
                        </span>
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-3">
                      {!saved.isDefault && (
                        <ActionButton action="default_card" extra={{ paymentMethodId: saved.id }} label="Make default" className="text-sm font-medium text-emerald-600 hover:text-emerald-500 disabled:opacity-50 dark:text-emerald-400" onDone={done} onError={failed} />
                      )}
                      <ActionButton action="remove_card" extra={{ paymentMethodId: saved.id }} label="Remove" confirm="Yes, remove" className="text-sm font-medium text-muted hover:text-red-500 disabled:opacity-50" onDone={done} onError={failed} />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-4 text-xs leading-6 text-muted">New cards are entered on Stripe&apos;s secure page. Your card number is never stored on PassPath.</p>
        </section>
      )}

      {!view.stripe && (view.status === "past_due" || cardOpen) && (
        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-base font-semibold">{view.status === "past_due" ? "Update your card" : "Change card"}</h3>
            {cardOpen && (
              <button type="button" onClick={() => setCardOpen(false)} className="text-xs text-muted underline">
                Close
              </button>
            )}
          </div>
          <div className="mt-5">
            <CardForm action="card" interval={interval} submitLabel={view.status === "past_due" ? `Update card and pay ${price}` : "Save card"} onDone={done} />
          </div>
        </section>
      )}

      {view.payments.length > 0 && (
        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <h3 className="text-base font-semibold">Payments</h3>
          <ul className="mt-4 divide-y divide-border">
            {view.payments.map((payment) => (
              <li key={payment.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block font-medium">{payment.description}</span>
                  <span className="block text-xs text-muted">
                    {formatDate(payment.date)}
                    {payment.cardLast4 ? ` · card ending ${payment.cardLast4}` : ""}
                    {payment.failureReason ? ` · ${payment.failureReason}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-semibold">{formatMoney(payment.amountCents, payment.currency)}</span>
                  <span className={`block text-xs ${payment.status === "paid" ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"}`}>
                    {payment.status === "paid" ? "Paid" : "Failed"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
