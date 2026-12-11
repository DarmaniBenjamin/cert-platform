"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Fades its content in when it scrolls into view. The content is visible by
 * default: it is only hidden (to be revealed) once this script is running and
 * the block is still below the screen, so the page never stays blank if
 * JavaScript loads late or not at all.
 */
export function ScrollReveal({
  children,
  className = "",
  delay = 0,
  fx,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  /** How it arrives: rising (the default), from the left or right, zooming, or out of a blur. */
  fx?: "left" | "right" | "zoom" | "blur";
}) {
  const element = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = element.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Already on screen: leave it as it is.
    if (node.getBoundingClientRect().top < window.innerHeight) return;

    node.classList.add("is-waiting");
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          node.classList.remove("is-waiting");
          observer.disconnect();
        }
      },
      { threshold: 0.05, rootMargin: "0px 0px -40px 0px" }
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      node.classList.remove("is-waiting");
    };
  }, []);

  return (
    <div ref={element} data-fx={fx} className={`scroll-reveal ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}
