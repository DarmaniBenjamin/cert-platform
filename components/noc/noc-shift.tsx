"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { NocShift, type SavedShift } from "@/lib/noc/engine";
import { NOC_SHIFTS, findShift, nextShift } from "@/lib/noc/shifts";
import { playSound } from "@/components/ui/sounds";
import { MONO } from "./noc-parts";
import { Avatar, StoryImage } from "./art";
import { doneKey, type ShiftDone } from "./shift-status";
import { Desktop, type Recording } from "./desktop/desktop";

/*
 * Progress is kept in this browser only. Recording mode (admins) uses its own key, so a take
 * never touches the admin's own run of the shift, and no student's progress is anywhere near
 * it (theirs lives in their own browsers).
 */
const storageKey = (id: string, recording: boolean) => (recording ? `passpath-noc-rec:${id}` : `passpath-noc:${id}`);
const RECORDING_KEY = "passpath-noc-recording";

function load(id: string, recording: boolean): SavedShift | null {
  try {
    const raw = localStorage.getItem(storageKey(id, recording));
    return raw ? (JSON.parse(raw) as SavedShift) : null;
  } catch {
    return null;
  }
}

function store(id: string, shift: NocShift | null, recording: boolean) {
  try {
    // A finished shift is remembered on its own, so the shift list can show it as completed
    // even after the student starts it again. (Recording takes don't count.)
    if (shift?.state.ended && !recording && !localStorage.getItem(doneKey(id))) {
      const report = shift.report();
      const done: ShiftDone = { at: Date.now(), score: report.reduce((sum, item) => sum + item.score, 0), of: report.reduce((sum, item) => sum + item.checks.length, 0) };
      localStorage.setItem(doneKey(id), JSON.stringify(done));
    }
    if (shift) localStorage.setItem(storageKey(id, recording), JSON.stringify(shift.save()));
    else localStorage.removeItem(storageKey(id, recording));
  } catch {
    // Private browsing: the shift just isn't kept between visits.
  }
}

function recordingStored() {
  try {
    return localStorage.getItem(RECORDING_KEY) === "on";
  } catch {
    return false;
  }
}

/** A NOC shift: the intro, the live shift, then the debrief. Rendered on the client only. */
export function NocShiftView({ id, canRecord = false }: { id: string; canRecord?: boolean }) {
  const scenario = findShift(id)!;
  const [recording, setRecording] = useState(() => canRecord && recordingStored());
  const [take, setTake] = useState(0);
  const [shift, setShift] = useState<NocShift | null>(() => {
    const saved = load(id, recording);
    return saved ? new NocShift(scenario, saved) : null;
  });

  // Recording mode hides the site's own header, menus, banners and help button.
  useEffect(() => {
    document.documentElement.classList.toggle("noc-recording", recording);
    return () => document.documentElement.classList.remove("noc-recording");
  }, [recording]);

  const switchRecording = (on: boolean) => {
    try {
      localStorage.setItem(RECORDING_KEY, on ? "on" : "off");
    } catch {
      // The choice just won't be remembered.
    }
    const saved = load(id, on);
    setRecording(on);
    setShift(saved ? new NocShift(scenario, saved) : null);
    setTake((value) => value + 1);
  };
  const persist = (current: NocShift | null) => store(id, current, recording);
  const controls: Recording | undefined = recording
    ? {
        onNewTake: () => {
          persist(null);
          setShift(new NocShift(scenario));
          setTake((value) => value + 1);
        },
        onExit: () => switchRecording(false),
      }
    : undefined;

  const chrome = recording ? <style>{".noc-recording [data-site-chrome]{display:none!important}"}</style> : null;
  if (!shift)
    return (
      <>
        {chrome}
        <Intro id={id} onStart={() => setShift(new NocShift(scenario))} canRecord={canRecord} recording={recording} setRecording={switchRecording} />
      </>
    );
  return (
    <>
      {chrome}
      <Running
        key={`${take}-${shift.state.time === 0 ? "new" : "resumed"}`}
        shift={shift}
        persist={persist}
        recording={controls}
        onRestart={() => {
          persist(null);
          setShift(null);
        }}
      />
    </>
  );
}

function Intro({
  id,
  onStart,
  canRecord,
  recording,
  setRecording,
}: {
  id: string;
  onStart: () => void;
  canRecord: boolean;
  recording: boolean;
  setRecording: (on: boolean) => void;
}) {
  const scenario = findShift(id)!;
  return (
    <div className={`mx-auto max-w-3xl px-4 py-10 sm:py-14 ${recording ? "text-lg" : ""}`}>
      {scenario.cover && <StoryImage name={scenario.cover.image} alt={scenario.cover.alt} title="Your first shift" eager className="mb-8 shadow-xl" />}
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
        {Object.entries(scenario.people).map(([key, person]) => (
          <div key={person.name} className="flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3">
            <Avatar person={key} name={person.name} size="h-10 w-10" />
            <div className="min-w-0">
              <p className="text-sm font-semibold">{person.name}</p>
              <p className="text-xs text-muted">{person.role}</p>
            </div>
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

      {canRecord && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-amber-500/50 bg-amber-500/5 p-4">
          <div className="min-w-0 text-sm">
            <p className="font-semibold">Recording mode {recording ? "is on" : "(admins only)"}</p>
            <p className="mt-1 text-xs leading-5 text-muted">
              Large text and a centred 9:16 layout, with your name, email, menus and site notices hidden. It uses its own copy of the shift, and &quot;New take&quot; in the
              Start menu resets it instantly. Students never see this.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRecording(!recording)}
            aria-pressed={recording}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${recording ? "bg-amber-500 text-black" : "border border-border"}`}
          >
            {recording ? "Turn off" : "Turn on"}
          </button>
        </div>
      )}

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

function Running({ shift, onRestart, persist, recording }: { shift: NocShift; onRestart: () => void; persist: (shift: NocShift | null) => void; recording?: Recording }) {
  useSyncExternalStore(
    (notify) => shift.subscribe(notify),
    () => shift.version,
    () => shift.version
  );
  const { state } = shift;
  const [paused, setPaused] = useState(false);

  // The shift clock: one real second at a time, saved as it goes.
  useEffect(() => {
    if (paused || state.ended) return;
    let ticks = 0;
    const timer = window.setInterval(() => {
      shift.advance(1);
      if (++ticks % 5 === 0) persist(shift);
    }, 1000);
    return () => {
      window.clearInterval(timer);
      persist(shift);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shift, paused, state.ended]);

  // The workstation fills the window: the page behind doesn't scroll.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  if (state.ended) return <Debrief shift={shift} onRestart={onRestart} persist={persist} />;
  return <Desktop shift={shift} paused={paused} setPaused={setPaused} recording={recording} />;
}

/** The ending: the final picture, a success sound and a thank-you, once, before the debrief. */
function Ending({ shift, onClose }: { shift: NocShift; onClose: () => void }) {
  const ending = shift.scenario.ending!;
  useEffect(() => playSound("complete"), []);
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm">
      <style>{"@keyframes noc-end-in{from{opacity:0;transform:scale(.97)}}"}</style>
      <div role="dialog" aria-modal="true" aria-label={ending.title} className="w-full max-w-2xl animate-[noc-end-in_.6s_ease-out] overflow-hidden rounded-2xl border border-white/15 bg-[#16181d] text-white shadow-2xl">
        <StoryImage name={ending.image} alt={ending.alt} title={ending.title} eager className="rounded-none" />
        <div className="space-y-4 p-6">
          <p className="text-[0.625rem] font-semibold uppercase tracking-[0.25em] text-amber-300">{ending.title}</p>
          {ending.lines.map((line) => {
            const person = shift.scenario.people[line.from];
            return (
              <div key={line.from} className="flex gap-3">
                <Avatar person={line.from} name={person?.name ?? line.from} size="h-10 w-10" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white/60">{person?.name}</p>
                  <p className="mt-0.5 text-sm leading-6 text-white/90">{line.text}</p>
                </div>
              </div>
            );
          })}
          <button type="button" autoFocus onClick={onClose} className="rounded-full bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-black hover:bg-emerald-400">
            See your debrief
          </button>
        </div>
      </div>
    </div>
  );
}

function Debrief({ shift, onRestart, persist }: { shift: NocShift; onRestart: () => void; persist: (shift: NocShift | null) => void }) {
  const [ending, setEnding] = useState(() => !!shift.scenario.ending && !shift.hasFlag("ending-seen"));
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
      {ending && (
        <Ending
          shift={shift}
          onClose={() => {
            shift.mark("ending-seen");
            persist(shift);
            setEnding(false);
          }}
        />
      )}
      <div className="mx-auto max-w-3xl px-4 py-10">
        {shift.scenario.ending && <StoryImage name={shift.scenario.ending.image} alt={shift.scenario.ending.alt} title={shift.scenario.ending.title} className="mb-8" />}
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
