"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type Details = {
  name: string;
  fullName: string;
  slug: string;
  provider: string;
  category: string;
  level: string;
  description: string;
  imageUrl: string;
};

const FIELDS: { key: keyof Details; label: string; textarea?: boolean; hint?: string }[] = [
  { key: "name", label: "Short name", hint: "e.g. CCNA" },
  { key: "fullName", label: "Full name", hint: "e.g. Cisco Certified Network Associate" },
  { key: "slug", label: "URL slug", hint: "Lowercase letters, numbers and hyphens. Changing it changes the course's address." },
  { key: "provider", label: "Certification provider" },
  { key: "category", label: "Category" },
  { key: "level", label: "Level" },
  { key: "description", label: "Description", textarea: true },
  { key: "imageUrl", label: "Image URL (optional)", hint: "An https:// address or a /media/… path from an uploaded image." },
];

/** Edit a course's details. Price is not editable here; it belongs to the purchasing model. */
export function CourseDetailsForm({ courseId, initial }: { courseId: string; initial: Details }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState(initial);
  const [state, setState] = useState({ busy: false, error: "", message: "" });

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState({ busy: true, error: "", message: "" });
    try {
      const response = await fetch(`/api/admin/courses/${courseId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ details }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to save course details.");
      setState({ busy: false, error: "", message: "Course details saved." });
      router.refresh();
    } catch (err) {
      setState({ busy: false, error: err instanceof Error ? err.message : "Unable to save course details.", message: "" });
    }
  }

  const input = "mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none transition focus:border-emerald-500";

  return (
    <section className="mt-8 rounded-2xl border border-border bg-surface">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between px-6 py-4 text-left">
        <span className="text-sm font-semibold">Course details</span>
        <span className="text-xs text-muted">{open ? "Hide ▴" : "Edit ▾"}</span>
      </button>
      {open && (
        <form onSubmit={save} className="grid gap-5 border-t border-border p-6 sm:grid-cols-2">
          {FIELDS.map((field) => (
            <label key={field.key} className={`block text-sm font-medium ${field.textarea ? "sm:col-span-2" : ""}`}>
              {field.label}
              {field.textarea ? (
                <textarea rows={4} required className={input} value={details[field.key]} onChange={(event) => setDetails({ ...details, [field.key]: event.target.value })} />
              ) : (
                <input required={field.key !== "imageUrl"} className={input} value={details[field.key]} onChange={(event) => setDetails({ ...details, [field.key]: event.target.value })} />
              )}
              {field.hint && <span className="mt-1 block text-xs font-normal text-muted">{field.hint}</span>}
            </label>
          ))}
          <div className="flex flex-col gap-3 sm:col-span-2">
            {state.error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{state.error}</p>}
            {state.message && <p className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400">{state.message}</p>}
            <button type="submit" disabled={state.busy} className="self-start rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50">
              {state.busy ? "Saving…" : "Save course details"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
