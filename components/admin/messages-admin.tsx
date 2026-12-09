"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { contactKindLabel } from "@/lib/contact";

export type MessageRow = {
  id: string;
  kind: string;
  name: string;
  email: string;
  isStudent: boolean;
  message: string;
  page: string | null;
  userAgent: string | null;
  status: string;
  sent: string;
};

const KIND_TONE: Record<string, string> = {
  problem: "bg-red-500/10 text-red-600 dark:text-red-400",
  question: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  billing: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  other: "bg-surface-secondary text-muted",
};

function replyLink(row: MessageRow) {
  const subject = `Re: your PassPath message`;
  const quoted = row.message.split("\n").map((line) => `> ${line}`).join("\n");
  return `mailto:${encodeURIComponent(row.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`Hi ${row.name.split(" ")[0]},\n\n\n\n${quoted}`)}`;
}

/** Admin inbox for Contact-page messages. */
export function MessagesAdmin({ rows }: { rows: MessageRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function act(id: string, action: "done" | "new" | "delete") {
    setBusy(id);
    setError("");
    try {
      const response = await fetch("/api/admin/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Something went wrong.");
      setConfirmDelete(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  if (!rows.length) {
    return <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted">No messages here.</p>;
  }

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{error}</p>}
      {rows.map((row) => (
        <article key={row.id} className={`rounded-2xl border bg-surface p-5 sm:p-6 ${row.status === "new" ? "border-emerald-500/40" : "border-border opacity-80"}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold ${KIND_TONE[row.kind] ?? KIND_TONE.other}`}>{contactKindLabel(row.kind)}</span>
                {row.status === "new" && <span className="rounded-md bg-emerald-500 px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-wider text-black">New</span>}
                <span className="text-xs text-muted">{row.sent}</span>
              </div>
              <p className="mt-2 text-sm font-semibold">
                {row.name} <span className="break-all font-normal text-muted">&lt;{row.email}&gt;</span>
                {row.isStudent && <span className="ml-2 text-[0.6875rem] font-medium text-emerald-600 dark:text-emerald-400">student</span>}
              </p>
              {row.page && (
                <p className="mt-1 text-xs text-muted">
                  From{" "}
                  {/* Only pages on this site become links (older messages were saved before the server checked this). */}
                  {/^\/(?![/\\])/.test(row.page) ? (
                    <Link href={row.page.split(" · ")[0]} className="break-all font-mono underline underline-offset-2" target="_blank" rel="noopener noreferrer">
                      {row.page}
                    </Link>
                  ) : (
                    <span className="break-all font-mono">{row.page}</span>
                  )}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <a href={replyLink(row)} className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90">
                Reply by email
              </a>
              <button
                type="button"
                disabled={busy === row.id}
                onClick={() => act(row.id, row.status === "new" ? "done" : "new")}
                className="rounded-md border border-border px-4 py-2 text-xs font-semibold transition hover:border-emerald-500/50 disabled:opacity-50"
              >
                {row.status === "new" ? "Mark handled" : "Mark as new"}
              </button>
              {confirmDelete === row.id ? (
                <button
                  type="button"
                  disabled={busy === row.id}
                  onClick={() => act(row.id, "delete")}
                  className="rounded-full bg-red-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Confirm delete
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(row.id)}
                  className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-muted transition hover:border-red-400/50 hover:text-red-500"
                >
                  Delete
                </button>
              )}
            </div>
          </div>
          <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6">{row.message}</p>
          {row.userAgent && <p className="mt-3 break-all text-[0.6875rem] text-muted/80">{row.userAgent}</p>}
        </article>
      ))}
    </div>
  );
}
