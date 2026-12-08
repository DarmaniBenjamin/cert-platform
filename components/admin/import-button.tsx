"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ImportButton({
  slug,
  disabled,
  pendingChanges,
  publishedUpdates = 0,
}: {
  slug: string;
  disabled: boolean;
  pendingChanges: number;
  /** Published lessons the package has changed and nobody has edited in the admin. */
  publishedUpdates?: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [updatePublished, setUpdatePublished] = useState(false);
  const total = pendingChanges + (updatePublished ? publishedUpdates : 0);

  async function run() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, updatePublished }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "The import failed. Nothing was saved.");
      // The page shows the result from the audit log, so it survives the refresh.
      router.replace(`/admin/import?imported=${encodeURIComponent(slug)}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The import failed. Nothing was saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={run}
        disabled={disabled || busy || total === 0}
        className="rounded-md bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {busy ? "Importing…" : total === 0 ? "Nothing new to import" : `Import ${total} change${total === 1 ? "" : "s"}`}
      </button>
      {publishedUpdates > 0 && (
        <label className="flex max-w-xs cursor-pointer items-start gap-2.5 text-xs leading-5 text-muted">
          <input type="checkbox" checked={updatePublished} onChange={(event) => setUpdatePublished(event.target.checked)} className="mt-0.5 h-4 w-4 accent-emerald-600" />
          <span>
            Also update {publishedUpdates} published {publishedUpdates === 1 ? "lesson" : "lessons"} with the package&apos;s new version. Only lessons you haven&apos;t edited in the admin are changed, and
            they stay published.
          </span>
        </label>
      )}
      {error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{error}</p>}
    </div>
  );
}
