"use client";

import { useState } from "react";
import { CONTACT_KINDS, type ContactKind } from "@/lib/contact";
import { FormStatus, buttonClass, inputClass, useJsonForm } from "@/components/student/form-kit";
import { Recaptcha } from "@/components/ui/recaptcha";

/** The Contact page form. A signed-in student's name and email are filled in and can't be changed here. */
export function ContactForm({
  kind: startKind,
  page,
  student,
  captcha = null,
}: {
  kind: ContactKind;
  page: string;
  student: { name: string; email: string } | null;
  captcha?: string | null;
}) {
  const [kind, setKind] = useState<ContactKind>(startKind);
  const [sent, setSent] = useState(false);
  const [token, setToken] = useState("");
  const [resetCaptcha, setResetCaptcha] = useState(0);
  const form = useJsonForm(
    "/api/contact",
    "POST",
    (_data, element) => {
      element.reset();
      setToken("");
      setSent(true);
    },
    () => setResetCaptcha((n) => n + 1)
  );

  if (sent) {
    return (
      <div role="status" className="rounded-3xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center sm:p-8">
        <span aria-hidden className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-xl font-bold text-black">✓</span>
        <h2 className="mt-4 text-xl font-semibold">Message sent</h2>
        <p className="mt-2 text-sm leading-6 text-muted">Thanks for getting in touch. We&apos;ll reply by email{student ? ` to ${student.email}` : ""}, usually within 2 business days.</p>
        <button type="button" onClick={() => setSent(false)} className="mt-5 text-sm font-semibold text-emerald-600 underline underline-offset-2 dark:text-emerald-400">
          Send another message
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        if (captcha && !token) {
          event.preventDefault();
          form.setError("Tick the “I'm not a robot” box first.");
          return;
        }
        const data = new FormData(event.currentTarget);
        form.submit(event, {
          captcha: token,
          kind,
          name: data.get("name"),
          email: data.get("email"),
          message: data.get("message"),
          website: data.get("website"),
          page,
        });
      }}
      className="space-y-6 rounded-3xl border border-border bg-surface p-5 sm:p-8"
    >
      <fieldset>
        <legend className="text-sm font-medium">What is it about?</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {CONTACT_KINDS.map((option) => (
            <label
              key={option.id}
              className={`flex cursor-pointer flex-col rounded-2xl border px-4 py-3 transition ${
                kind === option.id ? "border-emerald-500 bg-emerald-500/10" : "border-border hover:border-emerald-500/40"
              }`}
            >
              <span className="flex items-center gap-2 text-sm font-semibold">
                <input type="radio" name="kind" value={option.id} checked={kind === option.id} onChange={() => setKind(option.id)} className="accent-emerald-500" />
                {option.label}
              </span>
              <span className="mt-1 pl-6 text-xs leading-5 text-muted">{option.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {page && (
        <p className="rounded-xl bg-background px-4 py-3 text-xs text-muted">
          About the page <span className="break-all font-mono text-foreground">{page}</span>
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Your name
          <input name="name" required maxLength={100} autoComplete="name" defaultValue={student?.name} readOnly={!!student} className={`${inputClass} read-only:text-muted`} />
        </label>
        <label className="block text-sm font-medium">
          Email for our reply
          <input name="email" type="email" required maxLength={200} autoComplete="email" defaultValue={student?.email} readOnly={!!student} className={`${inputClass} read-only:text-muted`} />
        </label>
      </div>

      <label className="block text-sm font-medium">
        Message
        <textarea
          name="message"
          required
          minLength={10}
          maxLength={5000}
          rows={6}
          placeholder={
            kind === "problem"
              ? "What happened, and what did you expect? Include the lesson or lab name and the command you typed, if there was one."
              : "How can we help?"
          }
          className={`${inputClass} resize-y leading-6`}
        />
      </label>

      {/* Spam trap: hidden from people, filled in by bots. */}
      <div aria-hidden className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {captcha && <Recaptcha siteKey={captcha} onChange={setToken} resetKey={resetCaptcha} />}
      <FormStatus error={form.error} message="" />
      <button disabled={form.busy} className={`${buttonClass} sm:w-auto sm:px-8`}>
        {form.busy ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
