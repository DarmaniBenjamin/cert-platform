
"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function NewCoursePage() {
  const [form, setForm] = useState({
    name: "",
    slug: "",
    fullName: "",
    provider: "Cisco",
    category: "Networking",
    level: "Beginner",
    description: "",
    price: "0",
  });

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function updateField(
    field: keyof typeof form,
    value: string
  ) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function createSlug(value: string) {
    return value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/courses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          price: Number(form.price),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to create course.");
      }

      setMessage("Course saved successfully as a draft.");

      setForm({
        name: "",
        slug: "",
        fullName: "",
        provider: "Cisco",
        category: "Networking",
        level: "Beginner",
        description: "",
        price: "0",
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition focus:border-emerald-500";

  const labelClass =
    "block text-sm font-medium text-foreground";

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-6 py-12 lg:px-10">
        <Link
          href="/admin/courses"
          className="text-sm text-muted transition hover:text-primary"
        >
          ← Back to courses
        </Link>

        <div className="mt-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-500">
            Course management
          </p>

          <h1 className="mt-3 text-3xl font-bold tracking-tight">
            Create a new course
          </h1>

          <p className="mt-3 text-sm text-muted">
            Add the certification details. You can create modules,
            lessons and assessments after saving the course.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mt-10 space-y-8 rounded-3xl border border-border bg-surface p-6 md:p-9"
        >
          <section>
            <h2 className="text-lg font-semibold">
              Basic information
            </h2>

            <p className="mt-1 text-sm text-muted">
              Identify the certification students will prepare for.
            </p>

            <div className="mt-6 grid gap-6 md:grid-cols-2">
              <label className={labelClass}>
                Course name *
                <input
                  required
                  className={inputClass}
                  placeholder="CCNA"
                  value={form.name}
                  onChange={(event) => {
                    const value = event.target.value;
                    setForm((previous) => ({
                      ...previous,
                      name: value,
                      slug: createSlug(value),
                    }));
                  }}
                />
              </label>

              <label className={labelClass}>
                URL slug *
                <input
                  required
                  className={inputClass}
                  placeholder="ccna"
                  value={form.slug}
                  onChange={(event) =>
                    updateField("slug", createSlug(event.target.value))
                  }
                />
              </label>

              <label className={labelClass}>
                Full certification name *
                <input
                  required
                  className={inputClass}
                  placeholder="Cisco Certified Network Associate"
                  value={form.fullName}
                  onChange={(event) =>
                    updateField("fullName", event.target.value)
                  }
                />
              </label>

              <label className={labelClass}>
                Certification provider *
                <select
                  className={inputClass}
                  value={form.provider}
                  onChange={(event) =>
                    updateField("provider", event.target.value)
                  }
                >
                  <option>Cisco</option>
                  <option>CompTIA</option>
                  <option>Microsoft</option>
                  <option>Amazon Web Services</option>
                  <option>Other</option>
                </select>
              </label>

              <label className={labelClass}>
                Category *
                <select
                  className={inputClass}
                  value={form.category}
                  onChange={(event) =>
                    updateField("category", event.target.value)
                  }
                >
                  <option>Networking</option>
                  <option>Cybersecurity</option>
                  <option>IT Support</option>
                  <option>Cloud Computing</option>
                  <option>Other</option>
                </select>
              </label>

              <label className={labelClass}>
                Difficulty level *
                <select
                  className={inputClass}
                  value={form.level}
                  onChange={(event) =>
                    updateField("level", event.target.value)
                  }
                >
                  <option>Beginner</option>
                  <option>Intermediate</option>
                  <option>Advanced</option>
                </select>
              </label>
            </div>
          </section>

          <div className="border-t border-border" />

          <section>
            <h2 className="text-lg font-semibold">
              Course description
            </h2>

            <label className={`${labelClass} mt-5`}>
              Description *
              <textarea
                required
                rows={5}
                className={inputClass}
                placeholder="Describe what students will learn in this certification program..."
                value={form.description}
                onChange={(event) =>
                  updateField("description", event.target.value)
                }
              />
            </label>
          </section>

          <div className="border-t border-border" />

          <section>
            <h2 className="text-lg font-semibold">
              Pricing
            </h2>

            <p className="mt-1 text-sm text-muted">
              Set the course price. Enter 0 for a free course.
            </p>

            <label className={`${labelClass} mt-5 block max-w-sm`}>
              Price (USD) *
              <input
                required
                type="number"
                min="0"
                step="0.01"
                className={inputClass}
                value={form.price}
                onChange={(event) =>
                  updateField("price", event.target.value)
                }
              />
            </label>
          </section>

          {error && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-500">
              {error}
            </div>
          )}

          {message && (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-600 dark:text-emerald-400">
              {message}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
            <p className="text-xs text-muted">
              New courses are saved as drafts.
            </p>

            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-primary px-7 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save course draft"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
