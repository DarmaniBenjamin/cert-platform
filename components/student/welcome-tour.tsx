"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

/**
 * A short guided tour for new students. Each step highlights part of the page
 * (found by its data-tour attribute) and explains it. It runs once on the
 * Overview page; "Take the tour" in the help menu runs it again.
 */

type Step = { targets: string[]; title: string; text: string };

const STEPS: Step[] = [
  {
    targets: [],
    title: "Welcome to PassPath",
    text: "Here's a 30-second look around so you know where everything is. You can skip it and run it again any time from the help button.",
  },
  {
    targets: ["continue"],
    title: "Pick up where you left off",
    text: "This takes you straight to your next lesson. Lessons mix short reading, quick questions and a live lab you configure yourself.",
  },
  {
    targets: ["nav-courses", "menu"],
    title: "Courses",
    text: "Your course and its modules. Open one to see every lesson and how far you've got.",
  },
  {
    targets: ["nav-labs", "menu"],
    title: "Labs",
    text: "Hands-on practice on simulated Cisco routers and switches for your course. Finish every task to earn the lab's flag.",
  },
  {
    targets: ["nav-exams", "menu"],
    title: "Exams",
    text: "Timed mock exams weighted like the real thing, plus a short quiz for each module. Your score shows which topics to revisit.",
  },
  {
    targets: ["daily-review"],
    title: "Your daily review",
    text: "Every day, a few questions on lessons you've finished. It isn't graded: get one wrong and you see why, then it comes back until you get it right.",
  },
  {
    targets: ["account"],
    title: "Your account",
    text: "Change your name, email or password, and see which devices are signed in.",
  },
  {
    targets: ["help"],
    title: "Stuck? Ask us",
    text: "Report a problem or ask a question from any page. This is also where you can take this tour again.",
  },
];

type Box = { top: number; left: number; width: number; height: number };

function findTarget(step: Step): HTMLElement | null {
  for (const name of step.targets) {
    for (const element of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) return element;
    }
  }
  return null;
}

/**
 * Set once the tour has opened by itself in this browser tab. The layout's
 * autoStart flag is only re-read on a full page load, so without this the tour
 * would open again on every return to the Overview.
 */
let autoShown = false;

export function WelcomeTour({ autoStart }: { autoStart: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [index, setIndex] = useState<number | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  // Start: automatically for new students on the Overview, or when asked (?tour=1 or the help menu).
  useEffect(() => {
    if (pathname !== "/dashboard") return;
    const asked = new URLSearchParams(window.location.search).get("tour") === "1";
    if (!asked && (!autoStart || autoShown)) return;
    const timer = setTimeout(() => {
      setIndex(0);
      if (asked) window.history.replaceState(null, "", "/dashboard");
      else {
        // Shown once: mark it seen as soon as it opens, so leaving the page, refreshing
        // or closing the tab mid-way never brings it back by itself.
        autoShown = true;
        void fetch("/api/student/tour", { method: "POST" }).catch(() => null);
      }
    }, asked ? 200 : 900);
    return () => clearTimeout(timer);
  }, [pathname, autoStart]);
  useEffect(() => {
    const start = () => (pathname === "/dashboard" ? setIndex(0) : router.push("/dashboard?tour=1"));
    window.addEventListener("passpath:tour", start);
    return () => window.removeEventListener("passpath:tour", start);
  }, [pathname, router]);

  const step = index === null ? null : STEPS[index];

  const measure = useCallback(() => {
    if (!step) return;
    setSize({ width: window.innerWidth, height: window.innerHeight });
    const element = findTarget(step);
    if (!element) return setBox(null);
    const rect = element.getBoundingClientRect();
    setBox({ top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12 });
  }, [step]);

  useEffect(() => {
    if (!step) return;
    const element = findTarget(step);
    if (element) {
      const rect = element.getBoundingClientRect();
      if (rect.top < 80 || rect.bottom > window.innerHeight - 40) element.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior });
    }
    const frame = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step, measure]);

  const finish = useCallback(() => {
    setIndex(null);
    void fetch("/api/student/tour", { method: "POST" }).catch(() => null);
  }, []);

  useEffect(() => {
    if (index === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish();
      else if (event.key === "ArrowRight") setIndex((i) => (i === null ? i : Math.min(STEPS.length - 1, i + 1)));
      else if (event.key === "ArrowLeft") setIndex((i) => (i === null ? i : Math.max(0, i - 1)));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, finish]);

  if (index === null || !step) return null;
  const last = index === STEPS.length - 1;

  // The card sits under the highlighted element, or above it when there's no room, or in the middle.
  const cardWidth = Math.min(340, size.width - 32);
  const cardHeight = 270;
  let cardStyle: React.CSSProperties = { width: cardWidth, left: "50%", top: "50%", transform: "translate(-50%, -50%)" };
  if (box) {
    const left = Math.min(Math.max(16, box.left + box.width / 2 - cardWidth / 2), size.width - cardWidth - 16);
    const below = box.top + box.height + 14;
    if (below + cardHeight < size.height) cardStyle = { width: cardWidth, left, top: below };
    else if (box.top - 14 - cardHeight > 0) cardStyle = { width: cardWidth, left, bottom: size.height - box.top + 14 };
    // A tall element: keep the card on screen at the bottom.
    else cardStyle = { width: cardWidth, left, bottom: 16 };
  }

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      {box ? (
        <div
          className="pointer-events-none fixed rounded-lg ring-2 ring-emerald-400 transition-all duration-300"
          style={{ ...box, boxShadow: "0 0 0 9999px rgba(3, 10, 8, 0.72)" }}
        />
      ) : (
        <div className="fixed inset-0 bg-[rgba(3,10,8,0.72)]" />
      )}
      {/* Clicking outside the card does nothing, so a stray click doesn't end the tour. */}
      <div key={index} className="pop-in fixed rounded-md border border-border bg-background p-5 shadow-2xl" style={cardStyle}>
        <p className="font-mono text-[0.6875rem] uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
          {index + 1} of {STEPS.length}
        </p>
        <h2 id="tour-title" className="mt-2 text-lg font-semibold">
          {step.title}
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted">{step.text}</p>
        <div className="mt-4 flex gap-1" aria-hidden>
          {STEPS.map((_, i) => (
            <span key={i} className={`h-1 flex-1 rounded-full ${i <= index ? "bg-emerald-500" : "bg-surface-secondary"}`} />
          ))}
        </div>
        <div className="mt-5 flex items-center justify-between gap-3">
          <button type="button" onClick={finish} className="text-sm text-muted hover:text-foreground">
            {last ? "" : "Skip tour"}
          </button>
          <div className="flex gap-2">
            {index > 0 && (
              <button type="button" onClick={() => setIndex(index - 1)} className="rounded-md border border-border px-3.5 py-2 text-sm">
                Back
              </button>
            )}
            <button
              type="button"
              autoFocus
              onClick={() => (last ? finish() : setIndex(index + 1))}
              className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >
              {last ? "Start learning" : index === 0 ? "Show me around" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
