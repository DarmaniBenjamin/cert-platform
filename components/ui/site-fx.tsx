"use client";

import { useEffect, useRef } from "react";

/**
 * The public pages' motion, run from one place so the pages themselves stay server-rendered.
 * It reads plain markers in the HTML:
 *   .scroll-bar      is scaled to how far down the page the visitor is
 *   [data-scrub]     --p       how far the element has travelled up the screen (0 to 1);
 *                              data-scrub="pin" measures a tall pinned section instead
 *   .spot            --mx/--my where the pointer is over the card
 *   [data-tilt]      --rx/--ry a small 3D tilt towards the pointer
 *   [data-scrolled]  on <html>, once the page has moved, so the header can tighten up
 */
export function SiteFx() {
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const root = document.documentElement;
    let frame = 0;
    let pointerFrame = 0;
    let pointerX = 0;
    let pointerY = 0;
    let scrolled = false;

    const update = () => {
      frame = 0;
      const height = window.innerHeight;
      const room = root.scrollHeight - height;
      // Written straight onto the bar: a variable on <html> would make the browser restyle the whole page on every scroll.
      if (bar.current) bar.current.style.transform = `scaleX(${room > 0 ? Math.min(1, window.scrollY / room) : 0})`;
      if (scrolled !== window.scrollY > 24) {
        scrolled = !scrolled;
        root.toggleAttribute("data-scrolled", scrolled);
      }
      document.querySelectorAll<HTMLElement>("[data-scrub]").forEach((node) => {
        const box = node.getBoundingClientRect();
        // Nowhere near the screen: leave it alone.
        if (box.bottom < -height || box.top > height * 2) return;
        // "pin" is a tall section whose inside stays on screen: its progress is how far the page has moved through it.
        const p =
          node.dataset.scrub === "pin"
            ? Math.max(0, Math.min(1, -box.top / Math.max(1, box.height - height)))
            : still
              ? 1
              : Math.max(0, Math.min(1, (height * 0.82 - box.top) / (box.height + height * 0.25)));
        const value = p.toFixed(3);
        if (node.dataset.p !== value) {
          node.dataset.p = value;
          node.style.setProperty("--p", value);
        }
      });
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    const onPointer = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !(event.target instanceof Element)) return;
      const card = event.target.closest<HTMLElement>(".spot");
      if (card) {
        const box = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${event.clientX - box.left}px`);
        card.style.setProperty("--my", `${event.clientY - box.top}px`);
      }
      if (still) return;
      // The pointer can report hundreds of moves a second: tilt at most once per frame.
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (!pointerFrame) pointerFrame = requestAnimationFrame(tilt);
    };
    const tilt = () => {
      pointerFrame = 0;
      document.querySelectorAll<HTMLElement>("[data-tilt]").forEach((node) => {
        const box = node.getBoundingClientRect();
        if (box.bottom < 0 || box.top > window.innerHeight) return;
        const x = (pointerX - (box.left + box.width / 2)) / window.innerWidth;
        const y = (pointerY - (box.top + box.height / 2)) / window.innerHeight;
        node.style.setProperty("--ry", `${(x * 14).toFixed(1)}deg`);
        node.style.setProperty("--rx", `${(-y * 12).toFixed(1)}deg`);
      });
    };

    update();
    // Pages swap in without a reload, so look again when the document changes.
    const watcher = new MutationObserver(queue);
    watcher.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    window.addEventListener("pointermove", onPointer, { passive: true });
    return () => {
      watcher.disconnect();
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      window.removeEventListener("pointermove", onPointer);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(pointerFrame);
      root.removeAttribute("data-scrolled");
    };
  }, []);

  return <div ref={bar} aria-hidden className="scroll-bar" />;
}
