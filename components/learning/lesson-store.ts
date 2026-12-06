"use client";

import { useSyncExternalStore } from "react";

/**
 * Small localStorage store for lesson state (answers and saved lab configuration),
 * read with useSyncExternalStore so server and first client render agree.
 */
const EVENT = "certpath-lesson-store";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(EVENT, callback);
  };
}

export function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage may be full or disabled; the lesson still works for this visit.
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Raw stored string for a key (null on the server and when nothing is saved). */
export function useStored(key: string) {
  return useSyncExternalStore(
    subscribe,
    () => readStored(key),
    () => null
  );
}

export const answersKey = (lessonId: string) => `certpath-lesson-answers:${lessonId}`;
export const labStateKey = (lessonId: string, labId: string) => `certpath-lesson-lab:${lessonId}:${labId}`;
export const openSectionsKey = (lessonId: string) => `certpath-lesson-sections:${lessonId}`;
