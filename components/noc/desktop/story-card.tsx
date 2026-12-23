"use client";

import { useEffect, useRef, useState } from "react";
import type { NocShift, StoryBeat } from "@/lib/noc/engine";
import { StoryImage, preloadStory } from "../art";

/** How long the keyboard has to be quiet before a story card may open. */
const QUIET_MS = 1800;

/**
 * The illustrated story cards. A card never interrupts: it waits until the student has stopped
 * typing (and nothing is half-typed in a field), then opens with its picture and a line or
 * two. Enter, Esc or the button closes it, and each one appears only once.
 */
export function StoryCard({ shift, large }: { shift: NocShift; large?: boolean }) {
  const pending = shift.pendingStory();
  const lastKey = useRef(0);
  const [open, setOpen] = useState<StoryBeat | null>(null);

  // Fetch the shift's pictures quietly once things have settled, one at a time, so a card never
  // opens on an empty frame (and nothing competes with the first screen loading).
  const story = shift.scenario.story;
  useEffect(() => {
    if (!story?.length) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      for (const beat of story) {
        if (cancelled) return;
        await preloadStory(beat.image, 10_000);
      }
    }, 4000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [story]);

  useEffect(() => {
    const note = () => (lastKey.current = Date.now());
    window.addEventListener("keydown", note, true);
    return () => window.removeEventListener("keydown", note, true);
  }, []);

  // Check twice a second whether it's a good moment to show the waiting card; once it is, make
  // sure its picture is ready (or give up waiting after a moment) and open it.
  const opening = useRef(false);
  useEffect(() => {
    if (!pending || open) return;
    const timer = window.setInterval(() => {
      if (opening.current) return;
      const active = document.activeElement as HTMLInputElement | null;
      const typing = Date.now() - lastKey.current < QUIET_MS || (active && "value" in active && typeof active.value === "string" && active.value.length > 0);
      if (typing) return;
      opening.current = true;
      void preloadStory(pending.image).then(() => {
        opening.current = false;
        const stillTyping = Date.now() - lastKey.current < QUIET_MS;
        if (!stillTyping) setOpen(pending);
      });
    }, 500);
    return () => window.clearInterval(timer);
  }, [pending, open]);

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        dismiss();
      }
    };
    window.addEventListener("keydown", close, true);
    return () => window.removeEventListener("keydown", close, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function dismiss() {
    if (!open) return;
    shift.mark(`story:${open.id}`);
    setOpen(null);
  }

  if (!open) return null;
  return (
    <div className="absolute inset-0 z-[10000] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]" onClick={dismiss}>
      <style>{"@keyframes noc-card-in{from{opacity:0;transform:translateY(12px) scale(.98)}}"}</style>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={open.title}
        onClick={(event) => event.stopPropagation()}
        className={`w-full animate-[noc-card-in_.4s_ease-out] overflow-hidden rounded-2xl border border-white/15 bg-[#16181d] shadow-2xl ${large ? "max-w-[29rem]" : "max-w-[44rem]"}`}
      >
        <StoryImage name={open.image} alt={open.alt} title={open.title} eager className="rounded-none" />
        <div className="p-5">
          <p className="text-[0.625rem] font-semibold uppercase tracking-[0.2em] text-amber-300">{open.title}</p>
          <p className={`mt-2 leading-relaxed text-white/90 ${large ? "text-lg" : "text-sm"}`}>{open.text}</p>
          <button type="button" autoFocus onClick={dismiss} className="mt-4 rounded-full bg-amber-400 px-5 py-2 text-sm font-semibold text-black hover:bg-amber-300">
            Carry on
          </button>
        </div>
      </div>
    </div>
  );
}
