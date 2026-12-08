"use client";

import { useState, type FormEvent } from "react";
import { Recaptcha } from "@/components/ui/recaptcha";

export type CaptchaSettingsView = {
  enabled: boolean;
  siteKey: string;
  hasSecret: boolean;
  forms: string[];
  formChoices: { id: string; label: string }[];
};

const input = "mt-2 w-full rounded-lg border border-border bg-background px-4 py-3 font-mono text-base outline-none transition focus:border-emerald-500 sm:text-sm";
const KEY = /^[A-Za-z0-9_-]{20,100}$/;

export function CaptchaSettings({ initial }: { initial: CaptchaSettingsView }) {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [siteKey, setSiteKey] = useState(initial.siteKey);
  const [secretKey, setSecretKey] = useState("");
  const [hasSecret, setHasSecret] = useState(initial.hasSecret);
  const [forms, setForms] = useState(initial.forms);
  const [testToken, setTestToken] = useState("");
  // Google's answer works once: the test box is cleared after every save.
  const [resetTest, setResetTest] = useState(0);
  const [state, setState] = useState({ busy: false, error: "", message: "" });
  const [savedOn, setSavedOn] = useState(initial.enabled);

  const keyReady = KEY.test(siteKey.trim());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState({ busy: true, error: "", message: "" });
    try {
      const response = await fetch("/api/admin/settings/captcha", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled, siteKey: siteKey.trim(), secretKey: secretKey.trim(), forms, testToken }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to save.");
      setHasSecret(!!data.hasSecret);
      setSecretKey("");
      setSavedOn(enabled);
      setResetTest((n) => n + 1);
      setState({ busy: false, error: "", message: data.message });
    } catch (err) {
      setState({ busy: false, error: err instanceof Error ? err.message : "Unable to save.", message: "" });
      setResetTest((n) => n + 1);
    }
  }

  return (
    <section className="mt-12 border-t border-border pt-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl">reCAPTCHA</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
            Google&apos;s &ldquo;I&apos;m not a robot&rdquo; box. Stops bots from making fake accounts, spamming the contact form and guessing passwords.
          </p>
        </div>
        <span
          className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold ${
            savedOn ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-surface-secondary text-muted"
          }`}
        >
          {savedOn ? "On" : "Off"}
        </span>
      </div>

      <form onSubmit={submit} className="mt-6 space-y-6">
        <ol className="list-decimal space-y-2 border-l-2 border-emerald-500/40 py-1 pl-8 text-sm leading-6">
          <li>
            Open{" "}
            <a className="font-semibold text-emerald-600 underline underline-offset-2 dark:text-emerald-400" href="https://www.google.com/recaptcha/admin/create" target="_blank" rel="noreferrer">
              google.com/recaptcha/admin/create
            </a>{" "}
            and sign in with the site&apos;s Google account.
          </li>
          <li>
            Label: <span className="font-semibold">PassPath</span>. Type: <span className="font-semibold">Challenge (v2)</span>, then{" "}
            <span className="font-semibold">&ldquo;I&apos;m not a robot&rdquo; Checkbox</span>.
          </li>
          <li>
            Domains: add <span className="font-mono">passpath.org</span> (and <span className="font-mono">localhost</span> if you test on your computer). Submit.
          </li>
          <li>Copy the two keys Google shows into the boxes below, tick the test box, choose the forms and save.</li>
        </ol>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Site key
            <input
              className={input}
              value={siteKey}
              onChange={(event) => {
                setSiteKey(event.target.value);
                setTestToken("");
              }}
              placeholder="6Lc…"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
            <span className="mt-1 block text-xs font-normal text-muted">Public: it is shown in the page.</span>
          </label>
          <label className="block text-sm font-medium">
            Secret key
            <input
              type="password"
              className={input}
              value={secretKey}
              onChange={(event) => {
                setSecretKey(event.target.value);
                setTestToken("");
              }}
              placeholder={hasSecret ? "Saved · leave empty to keep it" : "6Lc…"}
              autoComplete="new-password"
              spellCheck={false}
            />
            <span className="mt-1 block text-xs font-normal text-muted">Private: stays on the server and is never shown again.</span>
          </label>
        </div>

        <fieldset>
          <legend className="text-sm font-medium">Show the box on</legend>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
            {initial.formChoices.map((choice) => (
              <label key={choice.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-emerald-500"
                  checked={forms.includes(choice.id)}
                  onChange={(event) =>
                    setForms((current) => (event.target.checked ? [...current, choice.id] : current.filter((id) => id !== choice.id)))
                  }
                />
                {choice.label}
              </label>
            ))}
          </div>
          {forms.includes("admin") && (
            <p className="mt-3 text-xs leading-5 text-amber-700 dark:text-amber-400">
              On admin sign-in too: if Google ever stops accepting the keys (for example after a domain change), you&apos;d need the server to switch it off. Students&apos; forms are enough for most sites.
            </p>
          )}
        </fieldset>

        <label className="flex items-center gap-3 text-sm font-medium">
          <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} className="h-4 w-4 accent-emerald-500" />
          Turn on the &ldquo;I&apos;m not a robot&rdquo; box
        </label>

        {enabled && (
          <div className="rounded-lg bg-surface-secondary/60 p-4">
            <p className="text-sm font-medium">Test the keys</p>
            <p className="mt-1 text-xs leading-5 text-muted">
              Tick the box. If it says &ldquo;Invalid domain for site key&rdquo;, add this site&apos;s domain in Google&apos;s reCAPTCHA settings.
            </p>
            <div className="mt-3">
              {keyReady ? (
                <Recaptcha key={siteKey.trim()} siteKey={siteKey.trim()} onChange={setTestToken} resetKey={resetTest} />
              ) : (
                <p className="text-xs text-muted">Paste the site key above to show the test box.</p>
              )}
            </div>
            {testToken && <p className="mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">✓ Ticked. Save to check it with Google.</p>}
          </div>
        )}

        {state.error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-500">{state.error}</p>}
        {state.message && <p role="status" className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400">{state.message}</p>}
        <button type="submit" disabled={state.busy} className="rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50">
          {state.busy ? "Checking…" : "Save reCAPTCHA settings"}
        </button>
      </form>
    </section>
  );
}
