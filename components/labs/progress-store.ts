"use client";

const KEY = "certpath-completed-labs";

/** Completed labs are remembered per browser until accounts exist. */
export function completedLabs(): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function markCompleted(id: string) {
  try {
    const next = Array.from(new Set([...completedLabs(), id]));
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage can be unavailable (private mode); completion still shows for this session.
  }
}
