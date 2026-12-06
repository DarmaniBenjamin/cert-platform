"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function DeleteContentButton({
  endpoint,
  label = "Delete",
  confirmMessage,
  onDeleted,
}: {
  endpoint: string;
  label?: string;
  confirmMessage: string;
  onDeleted?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (busy || !window.confirm(confirmMessage)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to delete.");
      onDeleted?.();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to delete.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={remove}
        className="rounded-lg border border-red-500/30 px-3 py-2 text-sm font-medium text-red-500 transition hover:bg-red-500/10 disabled:opacity-50"
      >
        {busy ? "Deleting..." : label}
      </button>
      {error && <span role="alert" className="max-w-48 text-xs text-red-500">{error}</span>}
    </span>
  );
}
