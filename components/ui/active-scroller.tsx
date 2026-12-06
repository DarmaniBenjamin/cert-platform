"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Put this inside a horizontally scrolling nav. On narrow screens it scrolls
 * the nav so the current page's link (aria-current="page") is visible instead
 * of being cut off at the edge.
 */
export function ActiveScroller() {
  const marker = useRef<HTMLSpanElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const nav = marker.current?.parentElement;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return;
    const left = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
    nav.scrollTo({ left: Math.max(0, left) });
  }, [pathname]);

  return <span ref={marker} hidden />;
}
