"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatDate, formatMoney, yearlyPrice } from "@/lib/billing/money";

type Settings = { mode: "off" | "test" | "stripe"; price: string; yearlyEnabled: boolean; yearlyDiscount: number; trialDays: number; trialLabIds: string[]; freeModuleIds: string[] };
type CourseRow = { id: string; name: string; isPublished: boolean; modules: { id: string; title: string }[] };
type LabRow = { id: string; title: string; level: string; topic: string };
type StripeStatus = { keyMode: "test" | "live" | null; secretHint: string; webhookSaved: boolean; webhookUrl: string };
type SubRow = { studentId: string; name: string; email: string; status: string; cancelAtPeriodEnd: boolean; periodEnd: string | null; priceCents: number; interval: string; card: string | null; note: string | null };
type PaymentRow = { id: string; date: string; email: string; amountCents: number; currency: string; status: string; description: string; failureReason: string | null };

const input = "mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-base outline-none transition focus:border-emerald-500 sm:text-sm";
const primary = "rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50";
const card = "rounded-2xl border border-border bg-surface p-5 sm:p-6";

async function send(url: string, method: string, body: unknown) {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data.message as string;
}

function Notice({ error, message }: { error: string; message: string }) {
  if (error) return <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{error}</p>;
  if (message) return <p role="status" className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400">{message}</p>;
  return null;
}

function useAction() {
  const [state, setState] = useState({ busy: false, error: "", message: "" });
  async function run(task: () => Promise<string>) {
    setState({ busy: true, error: "", message: "" });
    try {
      setState({ busy: false, error: "", message: await task() });
      return true;
    } catch (err) {
      setState({ busy: false, error: err instanceof Error ? err.message : "Something went wrong.", message: "" });
      return false;
    }
  }
  return { ...state, run };
}

const STATUS: Record<string, { label: string; tone: string }> = {
  trialing: { label: "Free trial", tone: "bg-sky-500/10 text-sky-700 dark:text-sky-300" },
  active: { label: "Paying", tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  past_due: { label: "Payment failed", tone: "bg-red-500/10 text-red-600 dark:text-red-400" },
  canceled: { label: "Ended", tone: "bg-surface-secondary text-muted" },
  free: { label: "Free access", tone: "bg-violet-500/10 text-violet-700 dark:text-violet-300" },
};

function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
}

export function BillingAdmin({
  initial,
  courses,
  labs,
  subscriptions,
  payments,
  revenue30,
  stripe,
}: {
  initial: Settings;
  courses: CourseRow[];
  labs: LabRow[];
  subscriptions: SubRow[];
  payments: PaymentRow[];
  revenue30: number;
  stripe: StripeStatus;
}) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [labFilter, setLabFilter] = useState("");
  const save = useAction();
  const free = useAction();
  const list = useAction();
  const [confirmEnd, setConfirmEnd] = useState<string | null>(null);
  const stripeSave = useAction();
  const stripeReady = !!stripe.keyMode && stripe.webhookSaved;

  const counts = subscriptions.reduce<Record<string, number>>((all, sub) => ({ ...all, [sub.status]: (all[sub.status] ?? 0) + 1 }), {});
  const monthlyCents = Math.round((Number(String(values.price).replace(/[$,\s]/g, "")) || 0) * 100);
  const yearlyCents = yearlyPrice(monthlyCents, values.yearlyDiscount);
  const shownLabs = labs.filter((lab) => `${lab.title} ${lab.topic} ${lab.level}`.toLowerCase().includes(labFilter.toLowerCase()));

  async function submitSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await save.run(() => send("/api/admin/billing/settings", "PUT", values))) router.refresh();
  }

  async function submitStripe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const ok = await stripeSave.run(() =>
      send("/api/admin/billing/stripe", "PUT", { secretKey: data.get("secretKey"), webhookSecret: data.get("webhookSecret") })
    );
    if (ok) {
      form.reset();
      router.refresh();
    }
  }

  async function submitFree(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const ok = await free.run(() =>
      send("/api/admin/billing/students", "POST", { action: "free", email: data.get("email"), until: data.get("until") || null, note: data.get("note") })
    );
    if (ok) {
      form.reset();
      router.refresh();
    }
  }

  async function endAccess(studentId: string) {
    if (confirmEnd !== studentId) return setConfirmEnd(studentId);
    setConfirmEnd(null);
    if (await list.run(() => send("/api/admin/billing/students", "POST", { action: "end", studentId }))) router.refresh();
  }

  async function runCharges() {
    if (await list.run(() => send("/api/admin/billing/students", "POST", { action: "run" }))) router.refresh();
  }

  return (
    <div className="mt-8 space-y-8">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["On free trial", counts.trialing ?? 0],
          ["Paying", counts.active ?? 0],
          ["Payment failed", counts.past_due ?? 0],
          ["Paid, last 30 days", formatMoney(revenue30)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-border bg-surface p-4">
            <p className="text-[0.625rem] font-semibold uppercase tracking-wider text-muted">{label}</p>
            <p className="mt-2 text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Stripe connection</h2>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              stripeReady
                ? stripe.keyMode === "live"
                  ? "bg-red-500/10 text-red-600 dark:text-red-400"
                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "bg-surface-secondary text-muted"
            }`}
          >
            {stripeReady ? `Connected · ${stripe.keyMode} keys` : stripe.keyMode || stripe.webhookSaved ? "Not finished" : "Not connected"}
          </span>
        </div>
        <p className="mt-1 text-sm text-muted">
          Stripe takes the card on its own secure page, so card numbers never touch PassPath. Paste the two keys here; they are not shown again.
        </p>

        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-muted">
          <li>
            In Stripe open <strong className="text-foreground">Developers → API keys</strong> and copy the <strong className="text-foreground">Secret key</strong> (sk_test_… for testing).
          </li>
          <li>
            Open <strong className="text-foreground">Developers → Webhooks → Add endpoint</strong>. Endpoint URL:{" "}
            <code className="break-all rounded bg-surface-secondary px-1.5 py-0.5 text-xs text-foreground">{stripe.webhookUrl}</code>. Select these events:{" "}
            <code className="rounded bg-surface-secondary px-1.5 py-0.5 text-xs text-foreground">checkout.session.completed</code>,{" "}
            <code className="rounded bg-surface-secondary px-1.5 py-0.5 text-xs text-foreground">customer.subscription.created</code>,{" "}
            <code className="rounded bg-surface-secondary px-1.5 py-0.5 text-xs text-foreground">customer.subscription.updated</code>,{" "}
            <code className="rounded bg-surface-secondary px-1.5 py-0.5 text-xs text-foreground">customer.subscription.deleted</code>,{" "}
            <code className="rounded bg-surface-secondary px-1.5 py-0.5 text-xs text-foreground">invoice.paid</code>,{" "}
            <code className="rounded bg-surface-secondary px-1.5 py-0.5 text-xs text-foreground">invoice.payment_failed</code>. Then copy its <strong className="text-foreground">Signing secret</strong> (whsec_…).
          </li>
          <li>
            Open <strong className="text-foreground">Settings → Billing → Customer portal</strong> and activate it, so students can change their card.
          </li>
        </ol>

        <form onSubmit={submitStripe} className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Secret key
            <input
              name="secretKey"
              type="password"
              autoComplete="off"
              spellCheck={false}
              className={input}
              placeholder={stripe.secretHint ? `Saved: ${stripe.secretHint}` : "sk_test_…"}
            />
          </label>
          <label className="block text-sm font-medium">
            Webhook signing secret
            <input
              name="webhookSecret"
              type="password"
              autoComplete="off"
              spellCheck={false}
              className={input}
              placeholder={stripe.webhookSaved ? "Saved" : "whsec_…"}
            />
          </label>
          <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center">
            <button type="submit" disabled={stripeSave.busy} className={primary}>
              {stripeSave.busy ? "Checking with Stripe…" : "Save Stripe keys"}
            </button>
            <div className="min-w-0 flex-1">
              <Notice error={stripeSave.error} message={stripeSave.message} />
            </div>
          </div>
          <p className="text-xs text-muted sm:col-span-2">Leave a box empty to keep what is saved. After saving, choose <strong>Stripe</strong> under Plan below and save.</p>
        </form>
      </section>

      <form onSubmit={submitSettings} className="space-y-8">
        <section className={card}>
          <h2 className="text-lg font-semibold">Plan</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {(
              [
                ["off", "Off", "Everyone can open every course, lab and exam for free. Nothing is locked."],
                ["test", "Test mode", "Trial and monthly plan are on, with test cards. No real money is charged."],
                ["stripe", "Stripe", stripeReady ? `Trial and monthly plan are on. Cards are taken and charged by Stripe (${stripe.keyMode} keys).` : "Save your Stripe keys below to turn this on."],
              ] as const
            ).map(([mode, label, text]) => (
              <label
                key={mode}
                className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition ${values.mode === mode ? "border-emerald-500 bg-emerald-500/5" : "border-border hover:border-emerald-500/40"}`}
              >
                <input
                  type="radio"
                  name="mode"
                  checked={values.mode === mode}
                  disabled={mode === "stripe" && !stripeReady}
                  onChange={() => setValues({ ...values, mode })}
                  className="mt-1 accent-emerald-500"
                />
                <span>
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="mt-1 block text-xs leading-5 text-muted">{text}</span>
                </span>
              </label>
            ))}
          </div>
          {values.mode === "test" && (
            <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-6 text-amber-800 dark:text-amber-300">
              Test mode is for trying the flow. On the live site anyone could unlock everything with a test card, so keep billing off there until a real
              payment provider is connected.
            </p>
          )}
          {values.mode === "stripe" && stripe.keyMode === "live" && (
            <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs leading-6 text-red-700 dark:text-red-300">
              <strong>Live keys:</strong> real cards will be charged real money.
            </p>
          )}
          {values.mode === "stripe" && stripe.keyMode === "test" && (
            <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-6 text-amber-800 dark:text-amber-300">
              Stripe test keys: students pay with Stripe test cards (4242 4242 4242 4242) and no real money moves. Anyone can unlock everything this way, so switch to live keys before you
              announce it.
            </p>
          )}
          {initial.mode === "stripe" && values.mode !== "stripe" && (
            <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-6 text-amber-800 dark:text-amber-300">
              Students who already pay through Stripe keep being charged by Stripe until they cancel or you end their access in the list below.
            </p>
          )}
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Monthly price (US$)
              <input inputMode="decimal" required className={input} value={values.price} onChange={(event) => setValues({ ...values, price: event.target.value })} />
              <span className="mt-1 block text-xs font-normal text-muted">A new price applies to new sign-ups; current students keep theirs.</span>
            </label>
            <label className="block text-sm font-medium">
              Free trial (days)
              <input
                type="number"
                min={0}
                max={90}
                required
                className={input}
                value={values.trialDays}
                onChange={(event) => setValues({ ...values, trialDays: Number(event.target.value) })}
              />
              <span className="mt-1 block text-xs font-normal text-muted">0 means no trial: students pay when they sign up.</span>
            </label>
          </div>

          <div className="mt-6 rounded-xl border border-border p-4">
            <label className="flex cursor-pointer items-start gap-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={values.yearlyEnabled}
                onChange={(event) => setValues({ ...values, yearlyEnabled: event.target.checked })}
                className="mt-1 accent-emerald-500"
              />
              <span>
                Also offer a yearly plan
                <span className="mt-1 block text-xs font-normal text-muted">
                  Students choose monthly or yearly when they sign up. The yearly price is twelve months of the monthly price minus your discount. Students already on a plan keep theirs.
                </span>
              </span>
            </label>
            {values.yearlyEnabled && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  Yearly discount (% off)
                  <input
                    type="number"
                    min={0}
                    max={90}
                    step={1}
                    required
                    className={input}
                    value={values.yearlyDiscount}
                    onChange={(event) => setValues({ ...values, yearlyDiscount: Number(event.target.value) })}
                  />
                  <span className="mt-1 block text-xs font-normal text-muted">0 means no discount. 20 means students pay for 9.6 of the 12 months.</span>
                </label>
                <div className="rounded-xl bg-surface-secondary p-4 text-sm">
                  <p className="text-[0.625rem] font-semibold uppercase tracking-wider text-muted">What students will see</p>
                  <p className="mt-2 text-lg font-semibold">{formatMoney(yearlyCents)} a year</p>
                  <p className="mt-1 text-xs text-muted">
                    {formatMoney(Math.round(yearlyCents / 12))} a month · saves {formatMoney(Math.max(0, monthlyCents * 12 - yearlyCents))} compared with paying monthly
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className={card}>
          <h2 className="text-lg font-semibold">Free during the trial</h2>
          <p className="mt-1 text-sm text-muted">
            Students on the trial can open these modules (their lessons, lesson labs and module quiz) and these labs. Everything else needs the paid
            plan.
          </p>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold">Modules · {values.freeModuleIds.length} chosen</h3>
              <div className="mt-3 max-h-96 space-y-4 overflow-y-auto pr-1">
                {courses.length === 0 && <p className="text-sm text-muted">No courses yet.</p>}
                {courses.map((course) => (
                  <div key={course.id}>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                      {course.name}
                      {!course.isPublished && " · draft"}
                    </p>
                    <div className="mt-2 space-y-1">
                      {course.modules.map((module, index) => (
                        <label key={module.id} className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-secondary">
                          <input
                            type="checkbox"
                            checked={values.freeModuleIds.includes(module.id)}
                            onChange={() => setValues({ ...values, freeModuleIds: toggle(values.freeModuleIds, module.id) })}
                            className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-500"
                          />
                          <span>
                            <span className="text-muted">{String(index + 1).padStart(2, "0")}</span> {module.title}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold">Labs · {values.trialLabIds.length} chosen</h3>
              <p className="mt-1 text-xs text-muted">Labs inside a free module&apos;s lessons are open anyway; these are extra labs from the lab catalogue.</p>
              <input placeholder="Filter labs" className={`${input} mt-3`} value={labFilter} onChange={(event) => setLabFilter(event.target.value)} />
              <div className="mt-3 max-h-80 space-y-1 overflow-y-auto pr-1">
                {shownLabs.map((lab) => (
                  <label key={lab.id} className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-secondary">
                    <input
                      type="checkbox"
                      checked={values.trialLabIds.includes(lab.id)}
                      onChange={() => setValues({ ...values, trialLabIds: toggle(values.trialLabIds, lab.id) })}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-500"
                    />
                    <span className="min-w-0">
                      {lab.title}
                      <span className="block text-xs text-muted">
                        {lab.level} · {lab.topic}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </section>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button type="submit" disabled={save.busy} className={primary}>
            {save.busy ? "Saving…" : "Save billing settings"}
          </button>
          <div className="min-w-0 flex-1">
            <Notice error={save.error} message={save.message} />
          </div>
        </div>
      </form>

      <section className={card}>
        <h2 className="text-lg font-semibold">Give free access</h2>
        <p className="mt-1 text-sm text-muted">Full access without paying, for example for testers or scholarship students. A running plan stops charging.</p>
        <form onSubmit={submitFree} className="mt-5 grid gap-4 sm:grid-cols-[1fr_11rem]">
          <label className="block text-sm font-medium">
            Student email
            <input name="email" type="email" required className={input} />
          </label>
          <label className="block text-sm font-medium">
            Until (optional)
            <input name="until" type="date" className={input} />
          </label>
          <label className="block text-sm font-medium sm:col-span-2">
            Note (optional)
            <input name="note" maxLength={200} className={input} placeholder="e.g. OECS scholarship" />
          </label>
          <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center">
            <button type="submit" disabled={free.busy} className={primary}>
              {free.busy ? "Saving…" : "Give free access"}
            </button>
            <div className="min-w-0 flex-1">
              <Notice error={free.error} message={free.message} />
            </div>
          </div>
        </form>
      </section>

      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Students with a plan</h2>
            <p className="mt-1 text-sm text-muted">{subscriptions.length} in total. Charges that are due are made when this page opens.</p>
          </div>
          <button type="button" onClick={runCharges} disabled={list.busy} className="rounded-md border border-border px-4 py-2 text-xs font-semibold transition hover:border-emerald-500/40 disabled:opacity-50">
            Charge what&apos;s due now
          </button>
        </div>
        <div className="mt-4">
          <Notice error={list.error} message={list.message} />
        </div>
        {subscriptions.length === 0 ? (
          <p className="mt-4 text-sm text-muted">No one has started a trial yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {subscriptions.map((sub) => {
              const status = STATUS[sub.status] ?? { label: sub.status, tone: "bg-surface-secondary text-muted" };
              const when = sub.periodEnd ? formatDate(sub.periodEnd) : "";
              const detail =
                sub.status === "trialing"
                  ? sub.cancelAtPeriodEnd ? `Cancelled · trial ends ${when}` : `First charge ${when}`
                  : sub.status === "active"
                    ? sub.cancelAtPeriodEnd ? `Cancelled · access until ${when}` : `Next charge ${when}`
                    : sub.status === "free"
                      ? when ? `Until ${when}` : "No end date"
                      : sub.status === "past_due" ? "Locked until the card is updated" : "";
              return (
                <li key={sub.studentId} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      <span className="truncate">{sub.name}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[0.6875rem] font-semibold ${status.tone}`}>{status.label}</span>
                    </p>
                    <p className="mt-1 break-all text-xs text-muted">{sub.email}</p>
                    <p className="mt-1 text-xs text-muted">
                      {[detail, sub.status !== "free" ? `${formatMoney(sub.priceCents)}/${sub.interval === "year" ? "year" : "month"}` : "", sub.card, sub.note].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {sub.status !== "canceled" && (
                    <span className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => endAccess(sub.studentId)}
                        disabled={list.busy}
                        className="rounded-md border border-border px-4 py-2 text-xs font-medium transition hover:border-red-400/40 hover:text-red-500 disabled:opacity-50"
                      >
                        {confirmEnd === sub.studentId ? "Yes, end access now" : "End access"}
                      </button>
                      {confirmEnd === sub.studentId && (
                        <button type="button" onClick={() => setConfirmEnd(null)} className="text-xs text-muted underline">
                          Keep
                        </button>
                      )}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className={card}>
        <h2 className="text-lg font-semibold">Recent payments</h2>
        {payments.length === 0 ? (
          <p className="mt-4 text-sm text-muted">No payments yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {payments.map((payment) => (
              <li key={payment.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block break-all font-medium">{payment.email}</span>
                  <span className="block text-xs text-muted">
                    {formatDate(payment.date)} · {payment.description}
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
        )}
      </section>
    </div>
  );
}
