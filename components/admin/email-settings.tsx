"use client";

import { useState, type FormEvent } from "react";

export type EmailSettingsView = {
  siteUrl: string;
  host: string;
  port: number;
  user: string;
  hasPassword: boolean;
  fromName: string;
  fromAddress: string;
};

const input = "mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-base outline-none transition focus:border-emerald-500 sm:text-sm";
const button = "rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50";

/** Common providers: picking one fills in the server and port and shows what to use as the password. */
const PRESETS = [
  { id: "gmail", label: "Gmail / Google Workspace", host: "smtp.gmail.com", port: 587, hint: "" },
  { id: "outlook", label: "Outlook / Microsoft 365", host: "smtp.office365.com", port: 587, hint: "Username: your full email address. SMTP sending must be allowed for the mailbox in Microsoft 365." },
  { id: "zoho", label: "Zoho Mail", host: "smtp.zoho.com", port: 587, hint: "Username: your full Zoho address. Use an app-specific password if two-factor sign-in is on." },
  { id: "brevo", label: "Brevo", host: "smtp-relay.brevo.com", port: 587, hint: "Username and password: the SMTP login and key from Brevo → SMTP & API." },
  { id: "resend", label: "Resend", host: "smtp.resend.com", port: 465, hint: "Username: resend. Password: an API key from Resend. The sender address must be on a domain you verified in Resend." },
  { id: "custom", label: "Other provider", host: "", port: 587, hint: "Use the SMTP details from your email provider. Port 587 (STARTTLS) is the usual choice; 465 uses TLS from the start." },
] as const;

function presetFor(host: string) {
  return PRESETS.find((preset) => preset.host && preset.host === host)?.id ?? (host ? "custom" : "gmail");
}

async function send(url: string, method: string, body: unknown) {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data as { message: string };
}

function Notice({ error, message }: { error: string; message: string }) {
  if (error) return <p role="alert" className="break-words rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{error}</p>;
  if (message) return <p role="status" className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400">{message}</p>;
  return null;
}

const link = "font-semibold text-emerald-600 underline underline-offset-2 dark:text-emerald-400";

type FieldValues = EmailSettingsView & { password: string };
type Setter = (field: keyof FieldValues) => (event: { target: { value: string } }) => void;

/** Gmail: only the address and an app password are needed; the server details are filled in. */
function GmailFields({ values, set, hasPassword }: { values: FieldValues; set: Setter; hasPassword: boolean }) {
  return (
    <div className="space-y-5">
      <ol className="list-decimal space-y-2 rounded-xl bg-emerald-500/5 p-4 pl-8 text-sm leading-6">
        <li>
          Sign in to the site&apos;s Google account and turn on{" "}
          <a className={link} href="https://myaccount.google.com/signinoptions/twosv" target="_blank" rel="noreferrer">2-Step Verification</a>.
          Google only allows app passwords when it is on.
        </li>
        <li>
          Open{" "}
          <a className={link} href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">App passwords</a>,
          type a name such as <span className="font-semibold">Packetwise site</span> and press Create.
        </li>
        <li>Copy the 16-letter password Google shows and paste it below with the Gmail address, then save and send a test email.</li>
      </ol>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Gmail address
          <input
            required
            type="email"
            className={input}
            value={values.user}
            onChange={set("user")}
            placeholder="packetwise@gmail.com"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </label>
        <label className="block text-sm font-medium">
          App password
          <input
            type="password"
            className={input}
            value={values.password}
            onChange={set("password")}
            autoComplete="new-password"
            required={!hasPassword}
            placeholder={hasPassword ? "Saved · leave empty to keep it" : "abcd efgh ijkl mnop"}
          />
        </label>
      </div>
      <label className="block text-sm font-medium">
        Sender name
        <input className={input} value={values.fromName} onChange={set("fromName")} placeholder="Packetwise" />
        <span className="mt-1 block text-xs font-normal text-muted">Students see this name in their inbox. Emails come from the Gmail address above.</span>
      </label>
      <p className="text-xs text-muted">
        The app password only lets the site send email; it can&apos;t be used to sign in to the Google account. It is stored in the site&apos;s database and never shown again.
        To disconnect, delete it in App passwords or turn off &ldquo;Send emails&rdquo; here.
      </p>
    </div>
  );
}

export function EmailSettings({ initial, adminEmail }: { initial: EmailSettingsView; adminEmail: string }) {
  const [values, setValues] = useState({ ...initial, password: "" });
  const [hasPassword, setHasPassword] = useState(initial.hasPassword);
  const [enabled, setEnabled] = useState(!!initial.host);
  const [preset, setPreset] = useState<string>(presetFor(initial.host));
  const [save, setSave] = useState({ busy: false, error: "", message: "" });
  const [testTo, setTestTo] = useState(adminEmail);
  const [test, setTest] = useState({ busy: false, error: "", message: "" });
  const [saved, setSaved] = useState(!!initial.host);

  const hint = PRESETS.find((item) => item.id === preset)?.hint ?? "";
  const set = (field: keyof typeof values) => (event: { target: { value: string } }) => {
    setValues((current) => ({ ...current, [field]: field === "port" ? Number(event.target.value) : event.target.value }));
    setSaved(false);
  };

  function choosePreset(id: string) {
    setPreset(id);
    const chosen = PRESETS.find((item) => item.id === id);
    if (chosen && chosen.host) setValues((current) => ({ ...current, host: chosen.host, port: chosen.port }));
    if (chosen?.id === "custom") setValues((current) => ({ ...current, host: "" }));
    setSaved(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSave({ busy: true, error: "", message: "" });
    try {
      const gmail = preset === "gmail";
      const payload = gmail
        ? { ...values, host: "smtp.gmail.com", port: 587, user: values.user.trim(), fromAddress: values.user.trim(), password: values.password.replace(/\s+/g, "") }
        : values;
      const data = await send("/api/admin/settings/email", "PUT", { ...payload, host: enabled ? payload.host : "" });
      if (gmail) setValues((current) => ({ ...current, host: "smtp.gmail.com", port: 587, fromAddress: current.user.trim() }));
      if (values.password) setHasPassword(true);
      setValues((current) => ({ ...current, password: "" }));
      setSaved(enabled);
      setSave({ busy: false, error: "", message: data.message });
    } catch (err) {
      setSave({ busy: false, error: err instanceof Error ? err.message : "Unable to save.", message: "" });
    }
  }

  async function sendTest() {
    setTest({ busy: true, error: "", message: "" });
    try {
      const data = await send("/api/admin/settings/email/test", "POST", { to: testTo });
      setTest({ busy: false, error: "", message: data.message });
    } catch (err) {
      setTest({ busy: false, error: err instanceof Error ? err.message : "The test email could not be sent.", message: "" });
    }
  }

  return (
    <section className="mt-10 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Email</h2>
          <p className="mt-1 text-sm text-muted">Used for password-reset links and email confirmation.</p>
          {saved && initial.host === "smtp.gmail.com" && initial.user && (
            <p className="mt-2 break-all text-sm">
              Sending from the Gmail account <span className="font-semibold">{initial.user}</span>
            </p>
          )}
        </div>
        <span
          className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
            saved ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
          }`}
        >
          {saved ? "Email is on" : enabled ? "Not saved yet" : "Email is off"}
        </span>
      </div>

      <form onSubmit={submit} className="mt-6 space-y-5">
        <label className="block text-sm font-medium">
          Site address
          <input type="url" placeholder="https://packetwise.example.com" className={input} value={values.siteUrl} onChange={set("siteUrl")} />
          <span className="mt-1 block text-xs font-normal text-muted">The address students use to reach the site. Links in emails point here.</span>
        </label>

        <label className="flex items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => {
              setEnabled(event.target.checked);
              setSaved(false);
            }}
            className="h-4 w-4 accent-emerald-500"
          />
          Send emails
        </label>

        {enabled && (
          <div className="space-y-5 rounded-xl border border-border p-4 sm:p-5">
            <label className="block text-sm font-medium">
              Email provider
              <select className={input} value={preset} onChange={(event) => choosePreset(event.target.value)}>
                {PRESETS.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
              {hint && <span className="mt-1 block text-xs font-normal text-muted">{hint}</span>}
            </label>
            {preset === "gmail" ? (
              <GmailFields values={values} set={set} hasPassword={hasPassword && initial.host === "smtp.gmail.com"} />
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
                  <label className="block text-sm font-medium">
                    SMTP server
                    <input required placeholder="smtp.example.com" className={input} value={values.host} onChange={set("host")} autoCapitalize="none" spellCheck={false} />
                  </label>
                  <label className="block text-sm font-medium">
                    Port
                    <input required type="number" min={1} max={65535} className={input} value={values.port} onChange={set("port")} />
                  </label>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-medium">
                    Username
                    <input className={input} value={values.user} onChange={set("user")} autoComplete="off" autoCapitalize="none" spellCheck={false} />
                  </label>
                  <label className="block text-sm font-medium">
                    Password
                    <input
                      type="password"
                      className={input}
                      value={values.password}
                      onChange={set("password")}
                      autoComplete="new-password"
                      placeholder={hasPassword ? "Saved · leave empty to keep it" : ""}
                    />
                  </label>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-medium">
                    Sender name
                    <input className={input} value={values.fromName} onChange={set("fromName")} placeholder="Packetwise" />
                  </label>
                  <label className="block text-sm font-medium">
                    Sender address
                    <input required type="email" className={input} value={values.fromAddress} onChange={set("fromAddress")} placeholder="no-reply@your-domain.com" />
                  </label>
                </div>
                <p className="text-xs text-muted">The password is stored in the site&apos;s database and is never shown again. Use an app password made only for sending email.</p>
              </>
            )}
          </div>
        )}

        <Notice error={save.error} message={save.message} />
        <button type="submit" disabled={save.busy} className={button}>{save.busy ? "Saving…" : "Save email settings"}</button>
      </form>

      {enabled && (
        <div className="mt-8 border-t border-border pt-6">
          <h3 className="text-sm font-semibold">Send a test email</h3>
          <p className="mt-1 text-xs text-muted">Uses the saved settings. Save first if you changed anything.</p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <input type="email" className={`${input} mt-0 sm:flex-1`} value={testTo} onChange={(event) => setTestTo(event.target.value)} aria-label="Send the test to" />
            <button type="button" onClick={sendTest} disabled={test.busy || !saved} className="shrink-0 rounded-full border border-border px-6 py-3 text-sm font-semibold transition hover:bg-background disabled:opacity-50">
              {test.busy ? "Sending…" : "Send test"}
            </button>
          </div>
          <div className="mt-3">
            <Notice error={test.error} message={test.message} />
          </div>
        </div>
      )}
    </section>
  );
}
