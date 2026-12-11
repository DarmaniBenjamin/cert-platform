"use client";

import { useEffect, useRef } from "react";

/**
 * Real footage behind a section (the server room on the landing page). It plays silently on a loop,
 * stops while it is off screen, and stays on its still picture for visitors who ask for less motion
 * or who have data saving turned on.
 */
export function HeroVideo({ src, poster, className = "" }: { src: string; poster?: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saving || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      video.pause();
      return;
    }
    const seen = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) video.play().catch(() => {});
      else video.pause();
    });
    seen.observe(video);
    return () => seen.disconnect();
  }, []);

  return <video ref={ref} aria-hidden className={className} src={src} poster={poster} autoPlay muted loop playsInline preload="metadata" />;
}
