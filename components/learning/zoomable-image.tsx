"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * A lesson image that opens full screen when tapped, so wide diagrams stay readable on phones:
 * the enlarged view is at least the diagram's own width and scrolls sideways if the screen is
 * narrower. Escape, the close button or a tap on the backdrop closes it.
 */
export function ZoomableImage({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="group relative mx-auto block max-w-full cursor-zoom-in" aria-label={`Enlarge: ${alt}`}>
        {/* Lesson images are author-supplied URLs of any size, so a plain img is used. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} loading="lazy" className="mx-auto max-h-[23.3333rem] w-auto max-w-full rounded-xl border border-border bg-white" />
        <span aria-hidden className="absolute bottom-2 right-2 rounded-md bg-black/60 px-2 py-0.5 text-[0.625rem] font-medium text-white opacity-80 transition group-hover:opacity-100 sm:opacity-0">
          Tap to enlarge
        </span>
      </button>
      {open &&
        createPortal(
          <div role="dialog" aria-modal="true" aria-label={alt} className="fixed inset-0 z-[100] flex flex-col bg-black/85 backdrop-blur-sm" onClick={() => setOpen(false)}>
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-white">
              <span className="min-w-0 truncate">{alt}</span>
              <button type="button" onClick={() => setOpen(false)} className="shrink-0 rounded-lg border border-white/30 px-3 py-1 font-medium transition hover:bg-white/10">
                Close
              </button>
            </div>
            <div className="flex flex-1 overflow-auto overscroll-contain px-4 pb-6" onClick={(event) => event.stopPropagation()}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={alt} className="m-auto block h-auto w-full min-w-[56rem] max-w-[90rem] shrink-0 rounded-xl bg-white" />
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
