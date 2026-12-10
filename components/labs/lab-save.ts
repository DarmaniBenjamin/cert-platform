"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Lab, type LabSnapshot } from "@/lib/netsim/lab";
import type { LabSpec } from "@/lib/netsim/labs";
import { readStored, useStored, writeStored } from "@/components/learning/lesson-store";

/** A saved copy of a lab. `snapshot: null` is a reset (start from a fresh network). */
export type SavedLabWork = { snapshot: LabSnapshot | null; savedAt: number };
type LocalCopy = SavedLabWork & { synced: boolean };

/** saved: on the account · saving: being sent · offline: kept in this browser until the connection is back. */
export type SaveStatus = "idle" | "saving" | "saved" | "offline";

const labSaveKey = (owner: string, labId: string) => `passpath-lab-save:${owner}:${labId}`;

function parseLocal(raw: string | null): LocalCopy | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value.savedAt !== "number" || (value.snapshot !== null && typeof value.snapshot !== "object")) return null;
    return { snapshot: value.snapshot, savedAt: value.savedAt, synced: !!value.synced };
  } catch {
    return null;
  }
}

/** Rebuild a lab from saved work and put each console at a clean prompt with a note. */
export function restoreLab(spec: LabSpec, snapshot: LabSnapshot) {
  const lab = Lab.fromSnapshot(spec, snapshot);
  for (const id of lab.order) {
    const dev = lab.device(id);
    if (!dev.ios) continue;
    dev.screen = ["", `${lab.hostname(id)}: your saved work has been restored.`, ""];
    dev.pending = null;
    dev.ios.session.mode = "user";
  }
  return lab;
}

/** Requests the browser may finish after the page closes are limited to 64 KB. */
const KEEPALIVE_LIMIT = 60_000;

/**
 * Live save for a standalone lab. Every change is written to this browser at once and sent
 * to the account a moment later. If the connection drops, the copy stays in the browser and
 * is sent again when the connection is back (or the next time the lab is opened). When the
 * tab is hidden or closed, any unsent work goes out straight away.
 *
 * `saved` is the newest copy of the two (account or browser) to restore when the lab starts.
 */
export function useLabLiveSave({ spec, owner, serverSaved }: { spec: LabSpec; owner: string; serverSaved: SavedLabWork | null }) {
  const key = labSaveKey(owner, spec.id);
  const raw = useStored(key);
  const local = useMemo(() => parseLocal(raw), [raw]);
  const saved = useMemo<SavedLabWork | null>(() => {
    const newest = local && (!serverSaved || local.savedAt > serverSaved.savedAt) ? local : serverSaved;
    return newest?.snapshot ? { snapshot: newest.snapshot, savedAt: newest.savedAt } : null;
  }, [local, serverSaved]);

  const [status, setStatus] = useState<SaveStatus>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sending = useRef(false);
  // push() calls itself again for a retry; the ref lets it do so.
  const again = useRef<() => void>(() => undefined);

  /** Send the browser's copy to the account if it hasn't been yet. */
  const push = useCallback(
    async (keepalive = false) => {
      const copy = parseLocal(readStored(key));
      if (!copy || copy.synced || sending.current) return;
      const body = JSON.stringify({ snapshot: copy.snapshot, savedAt: copy.savedAt });
      sending.current = true;
      setStatus("saving");
      try {
        const response = await fetch(`/api/student/labs/${spec.id}/save`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: keepalive && body.length < KEEPALIVE_LIMIT,
        });
        if (!response.ok) throw new Error(String(response.status));
        // Mark it sent, unless a newer change was written while this one was on its way.
        const now = parseLocal(readStored(key));
        if (now && now.savedAt === copy.savedAt) writeStored(key, JSON.stringify({ ...copy, synced: true }));
        setStatus(now && now.savedAt !== copy.savedAt ? "saving" : "saved");
        sending.current = false;
        if (now && now.savedAt !== copy.savedAt) again.current();
      } catch {
        sending.current = false;
        setStatus("offline");
        // Try again shortly; the "online" listener below also retries as soon as the connection is back.
        if (retry.current) clearTimeout(retry.current);
        retry.current = setTimeout(() => again.current(), 8000);
      }
    },
    [key, spec.id]
  );

  /** Record a change: in this browser now, on the account a moment later. */
  const record = useCallback(
    (snapshot: LabSnapshot | null) => {
      writeStored(key, JSON.stringify({ snapshot, savedAt: Date.now(), synced: false }));
      setStatus((value) => (value === "offline" ? value : "saving"));
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        void push();
      }, 800);
    },
    [key, push]
  );

  useEffect(() => {
    again.current = () => void push();
  }, [push]);

  useEffect(() => {
    // Work left unsent from an earlier visit (the connection dropped or the browser closed).
    const first = setTimeout(() => void push(), 0);
    const online = () => void push();
    const hidden = () => {
      if (document.visibilityState === "hidden") void push(true);
    };
    const leaving = () => void push(true);
    window.addEventListener("online", online);
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", leaving);
    return () => {
      window.removeEventListener("online", online);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", leaving);
      clearTimeout(first);
      if (timer.current) clearTimeout(timer.current);
      if (retry.current) clearTimeout(retry.current);
      void push(true);
    };
  }, [push]);

  return { saved, status, record };
}

/** One short line about the save, for the lab's sidebar or an exam's top bar. */
export function saveStatusText(status: SaveStatus) {
  if (status === "saving") return "Saving…";
  if (status === "saved") return "All work saved";
  if (status === "offline") return "Offline: your work is kept on this device and will sync when you're back online";
  return "Your work saves as you go";
}
