"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { splitGlossary, type GlossaryEntry, type GlossaryPiece } from "@/lib/glossary";

type Place = { left: number; top: number; above: boolean };

const WIDTH = 288; // px, the popup's width (narrower on small screens)
const GAP = 8;

/**
 * A glossary word: dotted underline, and a small card explaining it on hover (mouse) or
 * tap / click (touch and keyboard). The card is drawn in a portal so containers that clip
 * their content (tables, scroll boxes) can't cut it off.
 */
export function GlossaryTerm({ entry, children }: { entry: GlossaryEntry; children: React.ReactNode }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [pinned, setPinned] = useState(false);

  function measure(): Place | null {
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return null;
    const width = Math.min(WIDTH, window.innerWidth - 16);
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - 8);
    // Below the word, unless there isn't room and there is more room above.
    const above = rect.bottom + 160 > window.innerHeight && rect.top > window.innerHeight - rect.bottom;
    return { left, top: above ? rect.top - GAP : rect.bottom + GAP, above };
  }

  function open(pin: boolean) {
    setPlace(measure());
    setPinned(pin);
  }

  function close() {
    setPlace(null);
    setPinned(false);
  }

  // While open: close on Escape, on scrolling or resizing, and (when opened by a tap) on a tap elsewhere.
  useEffect(() => {
    if (!place) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!button.current?.contains(target) && !card.current?.contains(target)) close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [place]);

  useEffect(
    () => () => {
      if (hoverTimer.current) clearTimeout(hoverTimer.current);
    },
    []
  );

  const width = typeof window === "undefined" ? WIDTH : Math.min(WIDTH, window.innerWidth - 16);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-describedby={place ? id : undefined}
        aria-expanded={!!place}
        onClick={() => (place && pinned ? close() : open(true))}
        onPointerEnter={(event) => {
          if (event.pointerType !== "mouse") return;
          if (hoverTimer.current) clearTimeout(hoverTimer.current);
          hoverTimer.current = setTimeout(() => open(false), 120);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== "mouse") return;
          if (hoverTimer.current) clearTimeout(hoverTimer.current);
          if (!pinned) hoverTimer.current = setTimeout(close, 120);
        }}
        className="inline cursor-help border-0 bg-transparent p-0 text-left font-[inherit] text-inherit underline decoration-emerald-500/60 decoration-dotted decoration-[0.09em] underline-offset-[0.22em] transition hover:decoration-emerald-500"
      >
        {children}
      </button>
      {place &&
        createPortal(
          <div
            ref={card}
            id={id}
            role="tooltip"
            onPointerEnter={() => hoverTimer.current && clearTimeout(hoverTimer.current)}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse" && !pinned) close();
            }}
            style={{ left: place.left, top: place.top, width, transform: place.above ? "translateY(-100%)" : undefined }}
            className="fixed z-[80] rounded-lg border border-border bg-surface p-3.5 text-left text-sm leading-6 text-foreground shadow-xl"
          >
            <p className="font-semibold">
              {entry.term}
              {entry.full && <span className="font-normal text-muted"> · {entry.full}</span>}
            </p>
            <p className="mt-1 text-muted">{entry.def}</p>
          </div>,
          document.body
        )}
    </>
  );
}

/**
 * Plain text with glossary words made explainable, each marked the first time it appears.
 * Pass `pieces` (from splitGlossaryAll) instead of `text` when several pieces of text form
 * one paragraph, so a word isn't marked again in each of them.
 */
export function GlossaryText({ text, pieces: given }: { text?: string; pieces?: GlossaryPiece[] }) {
  const pieces = given ?? splitGlossary(text ?? "");
  return (
    <>
      {pieces.map((piece, index) =>
        piece.entry ? (
          <GlossaryTerm key={index} entry={piece.entry}>
            {piece.text}
          </GlossaryTerm>
        ) : (
          piece.text
        )
      )}
    </>
  );
}
