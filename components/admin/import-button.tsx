"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ImportButton({ slug, disabled, pendingChanges }: { slug: string; disabled: boolean; pendingChanges: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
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
        disabled={disabled || busy || pendingChanges === 0}
        className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {busy ? "Importing…" : pendingChanges === 0 ? "Nothing new to import" : `Import ${pendingChanges} change${pendingChanges === 1 ? "" : "s"} as drafts`}
      </button>
      {error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{error}</p>}
    </div>
  );
}
