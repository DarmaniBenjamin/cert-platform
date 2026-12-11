"use client";

import { useEffect } from "react";

/**
 * The public pages' motion, run from one place so the pages themselves stay server-rendered.
 * It reads plain markers in the HTML:
 *   .scroll-bar      --scroll  how far down the page the visitor is (0 to 1)
 *   [data-scrub]     --p       how far the element has travelled up the screen (0 to 1);
 *                              data-scrub="pin" measures a tall pinned section instead
 *   .spot            --mx/--my where the pointer is over the card
 *   [data-tilt]      --rx/--ry a small 3D tilt towards the pointer
 *   [data-scrolled]  on <html>, once the page has moved, so the header can tighten up
 */
export function SiteFx() {
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const root = document.documentElement;
    let frame = 0;

    const update = () => {
      frame = 0;
      const height = window.innerHeight;
      const room = root.scrollHeight - height;
      root.style.setProperty("--scroll", room > 0 ? String(Math.min(1, window.scrollY / room)) : "0");
      root.toggleAttribute("data-scrolled", window.scrollY > 24);
      document.querySelectorAll<HTMLElement>("[data-scrub]").forEach((node) => {
        const box = node.getBoundingClientRect();
        // "pin" is a tall section whose inside stays on screen: its progress is how far the page has moved through it.
        const p =
          node.dataset.scrub === "pin"
            ? Math.max(0, Math.min(1, -box.top / Math.max(1, box.height - height)))
            : still
              ? 1
              : Math.max(0, Math.min(1, (height * 0.82 - box.top) / (box.height + height * 0.25)));
        node.style.setProperty("--p", p.toFixed(4));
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
      document.querySelectorAll<HTMLElement>("[data-tilt]").forEach((node) => {
        const box = node.getBoundingClientRect();
        if (box.bottom < 0 || box.top > window.innerHeight) return;
        const x = (event.clientX - (box.left + box.width / 2)) / window.innerWidth;
        const y = (event.clientY - (box.top + box.height / 2)) / window.innerHeight;
        node.style.setProperty("--ry", `${(x * 14).toFixed(2)}deg`);
        node.style.setProperty("--rx", `${(-y * 12).toFixed(2)}deg`);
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
      root.removeAttribute("data-scrolled");
    };
  }, []);

  return <div aria-hidden className="scroll-bar" />;
}
