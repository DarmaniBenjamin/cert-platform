"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { NocShift, type SavedShift } from "@/lib/noc/engine";
import { NOC_SHIFTS, findShift, nextShift } from "@/lib/noc/shifts";
import { MONO } from "./noc-parts";
import { Desktop } from "./desktop/desktop";

const storageKey = (id: string) => `passpath-noc:${id}`;

function load(id: string): SavedShift | null {
  try {
    const raw = localStorage.getItem(storageKey(id));
    return raw ? (JSON.parse(raw) as SavedShift) : null;
  } catch {
    return null;
  }
}

function store(id: string, shift: NocShift | null) {
  try {
    if (shift) localStorage.setItem(storageKey(id), JSON.stringify(shift.save()));
    else localStorage.removeItem(storageKey(id));
  } catch {
    // Private browsing: the shift just isn't kept between visits.
  }
}

/** A NOC shift: the intro, the live shift, then the debrief. Rendered on the client only. */
export function NocShiftView({ id }: { id: string }) {
  const scenario = findShift(id)!;
  const [shift, setShift] = useState<NocShift | null>(() => {
    const saved = load(id);
    return saved ? new NocShift(scenario, saved) : null;
  });

  if (!shift) return <Intro id={id} onStart={() => setShift(new NocShift(scenario))} />;
  return (
    <Running
      key={shift.state.time === 0 ? "new" : "resumed"}
      shift={shift}
      onRestart={() => {
        store(id, null);
        setShift(null);
      }}
    />
  );
}

function Intro({ id, onStart }: { id: string; onStart: () => void }) {
  const scenario = findShift(id)!;
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
      <p className="text-[0.625rem] font-semibold uppercase tracking-[0.25em] text-emerald-600 dark:text-emerald-400">
        {scenario.series ? `Week 1 · Day ${scenario.series.day} of ${NOC_SHIFTS.length} · ${scenario.series.help}` : "NOC shift simulator"} · {scenario.company}
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{scenario.title}</h1>
      <div className="mt-6 space-y-4 text-[0.9375rem] leading-7 text-foreground/85">
        {scenario.intro.story.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {Object.values(scenario.people).map((person) => (
          <div key={person.name} className="rounded-xl border border-border bg-surface px-4 py-3">
            <p className="text-sm font-semibold">{person.name}</p>
            <p className="text-xs text-muted">{person.role}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
        <p className="text-sm font-semibold">How the shift works</p>
        <ul className="mt-3 space-y-2 text-sm leading-6 text-foreground/80">
          {scenario.intro.tips.map((tip) => (
            <li key={tip} className="flex gap-2">
              <span className="text-emerald-500">▸</span>
              {tip}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">
          The shift clock runs {scenario.speed}× faster than real time. At the end you write a short handover for the next shift. Your progress is saved in this browser, so you can leave and
          come back. Best on a laptop or tablet.
        </p>
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <button type="button" onClick={onStart} className="rounded-full bg-emerald-500 px-7 py-3 text-sm font-semibold text-black transition hover:bg-emerald-400">
          Start my shift
        </button>
        <Link href="/noc" className="rounded-full border border-border px-6 py-3 text-sm font-medium">
          Back
        </Link>
      </div>
    </div>
  );
}

function Running({ shift, onRestart }: { shift: NocShift; onRestart: () => void }) {
  useSyncExternalStore(
    (notify) => shift.subscribe(notify),
    () => shift.version,
    () => shift.version
  );
  const { scenario, state } = shift;
  const [paused, setPaused] = useState(false);

  // The shift clock: one real second at a time, saved as it goes.
  useEffect(() => {
    if (paused || state.ended) return;
    let ticks = 0;
    const timer = window.setInterval(() => {
      shift.advance(1);
      if (++ticks % 5 === 0) store(scenario.id, shift);
    }, 1000);
    return () => {
      window.clearInterval(timer);
      store(scenario.id, shift);
    };
  }, [shift, paused, state.ended, scenario.id]);

  // The workstation fills the window: the page behind doesn't scroll.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  if (state.ended) return <Debrief shift={shift} onRestart={onRestart} />;
  return <Desktop shift={shift} paused={paused} setPaused={setPaused} />;
}

function Debrief({ shift, onRestart }: { shift: NocShift; onRestart: () => void }) {
  const report = shift.report();
  const total = report.reduce((sum, row) => sum + row.score, 0);
  const max = report.length * 4;
  const share = max ? total / max : 0;
  const next = nextShift(shift.scenario.id);
  const verdict =
    share >= 0.9
      ? next
        ? `Marcus: "Really good. Calm, careful and your notes were clear. Same again tomorrow, with a bit more to do."`
        : "Renee's verdict: you're ready for the rotation. Calm, quick and your notes were clear."
      : share >= 0.7
        ? `Marcus: "Solid. Tighten up the points below${next ? " before tomorrow" : ""} and you'll be running nights on your own."`
        : `Marcus: "Not there yet, and that's normal. Read through each ticket below, then take the shift again${next ? " before you move on" : ""}."`;
  const unplanned = report.filter((row) => !row.incident);
  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-background text-foreground">
      <div className="mx-auto max-w-3xl px-4 py-10">
        <p className="text-[0.625rem] font-semibold uppercase tracking-[0.25em] text-emerald-600 dark:text-emerald-400">Shift debrief · {shift.scenario.company}</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">{shift.scenario.title}</h1>
        <p className="mt-2 text-sm text-muted">
          Ended {shift.clock()} · {report.length} ticket{report.length === 1 ? "" : "s"} · {total}/{max} checks met
        </p>
        <p className="mt-5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm leading-6">{verdict}</p>
        {unplanned.length > 0 && (
          <p className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm leading-6">
            {unplanned.length === 1 ? "One outage" : `${unplanned.length} outages`} came from changes made during the shift, not from the scenario. On a real NOC, check what a command will
            affect before you press Enter, and note every change you make.
          </p>
        )}

        <div className="mt-8 space-y-4">
          {report.map(({ ticket, incident, checks, askedForHelp }) => (
            <article key={ticket.id} className="rounded-2xl border border-border bg-surface p-5">
              <p style={MONO} className="text-xs text-muted">
                #{ticket.id} · opened {shift.clock(ticket.createdAt).slice(4)}
                {ticket.resolvedAt !== null ? ` · resolved ${shift.clock(ticket.resolvedAt).slice(4)}` : " · not resolved"}
              </p>
              <h2 className="mt-1 text-base font-semibold">{ticket.title}</h2>
              <ul className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
                {checks.map((check) => (
                  <li key={check.label} className={check.ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-600 dark:text-red-300"}>
                    {check.ok ? "✓" : "✗"} {check.label}
                  </li>
                ))}
              </ul>
              {askedForHelp && <p className="mt-2 text-xs text-muted">You called Marcus for help on this one. That&apos;s fine, but try to get it on your own next time.</p>}
              {incident ? (
                <div className="mt-4 space-y-2 text-sm leading-6">
                  <p>
                    <span className="font-semibold">What happened: </span>
                    {incident.debrief.what}
                  </p>
                  <p>
                    <span className="font-semibold">Why: </span>
                    {incident.debrief.why}
                  </p>
                  <div>
                    <p className="font-semibold">The fix:</p>
                    <ul style={MONO} className="mt-1 space-y-1 rounded-lg bg-[#0b1210] p-3 text-xs leading-5 text-emerald-50">
                      {incident.debrief.fix.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                  {ticket.cause && ticket.cause !== incident.cause && (
                    <p className="text-xs text-muted">
                      You chose &quot;{shift.scenario.causes.find((item) => item.id === ticket.cause)?.label}&quot;; the real cause was &quot;
                      {shift.scenario.causes.find((item) => item.id === incident.cause)?.label}&quot;.
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-4 text-sm leading-6">This outage wasn&apos;t part of tonight&apos;s scenario: something changed during the shift broke it.</p>
              )}
            </article>
          ))}
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <section className="rounded-2xl border border-border bg-surface p-5">
            <p className="text-sm font-semibold">Your handover</p>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-foreground/85">{shift.state.handover || "You ended the shift without writing a handover. On a real NOC the next shift would start blind."}</p>
          </section>
          <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
            <p className="text-sm font-semibold">How Marcus would write it</p>
            <p className="mt-2 text-sm leading-6 text-foreground/85">{shift.scenario.handover.example}</p>
            <p className="mt-3 text-xs text-muted">Ticket numbers, what broke, why, what was done, and anything left for the next shift.</p>
          </section>
        </div>

        {shift.scenario.learn.length > 0 && (
          <section className="mt-4 rounded-2xl border border-border bg-surface p-5">
            <p className="text-sm font-semibold">Commands from tonight</p>
            <dl className="mt-3 space-y-2.5 text-sm">
              {shift.scenario.learn.map((item) => (
                <div key={item.command} className="grid gap-1 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] sm:gap-4">
                  <dt style={MONO} className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {item.command}
                  </dt>
                  <dd className="leading-6 text-foreground/80">{item.what}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <div className="mt-8 flex flex-wrap gap-3">
          {next && (
            <Link href={`/noc/${next.id}`} className="rounded-full bg-emerald-500 px-6 py-3 text-sm font-semibold text-black hover:bg-emerald-400">
              Next: {next.series?.label ?? next.title} →
            </Link>
          )}
          <button
            type="button"
            onClick={onRestart}
            className={`rounded-full px-6 py-3 text-sm font-semibold ${next ? "border border-border" : "bg-emerald-500 text-black hover:bg-emerald-400"}`}
          >
            Take the shift again
          </button>
          <Link href="/noc" className="rounded-full border border-border px-6 py-3 text-sm font-medium">
            Back to NOC shifts
          </Link>
        </div>
      </div>
    </div>
  );
}
