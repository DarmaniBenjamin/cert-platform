"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Lab } from "@/lib/netsim/lab";
import { buildFrames, echoSchedule, replyTime, type Frame } from "@/components/labs/terminal-playback";
import { MODELS } from "@/lib/netsim/catalog";
import { WlcGui } from "@/components/labs/wlc-gui";
import { PcIpSettings } from "@/components/labs/pc-ip-settings";
import { GlossaryText } from "@/components/ui/glossary-term";

/** Phones and tablets: a touch screen with no physical keyboard keys like Tab and the arrows. */
const COARSE = "(pointer: coarse)";
function subscribeCoarse(callback: () => void) {
  const query = window.matchMedia(COARSE);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
const useTouchScreen = () =>
  useSyncExternalStore(subscribeCoarse, () => window.matchMedia(COARSE).matches, () => false);

/** The phone key bar: keys that are missing or hidden on on-screen keyboards. */
const KEYS = [
  { id: "tab", label: "Tab", name: "Tab: complete the command", wide: true },
  { id: "help", label: "?", name: "Question mark: help" },
  { id: "up", label: "↑", name: "Previous command" },
  { id: "down", label: "↓", name: "Next command" },
  { id: "ctrl-z", label: "^Z", name: "Control Z: back to privileged mode", wide: true },
  { id: "ctrl-c", label: "^C", name: "Control C: clear the line", wide: true },
  { id: "/", label: "/", name: "Slash" },
  { id: ".", label: ".", name: "Dot" },
  { id: "-", label: "-", name: "Dash" },
] as const;
type KeyId = (typeof KEYS)[number]["id"];

/** "finish lab" (also "end lab"): ends a lesson's lab and asks for the flag. */
export const FINISH = /^\s*(finish|end)[\s-]*lab\s*$/i;

const TERMINAL_FONT = {
  fontFamily: 'var(--font-code), ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};

export function LabConsole({
  lab,
  onChange,
  started,
  onStart,
  onReset,
  overlay = null,
  corner = null,
  onFinish,
  screenHeight = "h-[31.1111rem]",
  tabs,
  device: fixedDevice,
  bare = false,
}: {
  lab: Lab;
  onChange: () => void;
  started: boolean;
  onStart: () => void;
  onReset: () => void;
  /** Only these devices get a tab (the NOC shift hides most PCs). Defaults to every device. */
  tabs?: string[];
  /** The device the console opens on (and, when bare, the only one it shows). */
  device?: string;
  /**
   * Just the terminal, filling its parent, with no frame, device tabs or buttons: a window of
   * the NOC desktop (its terminal app or one SSH session).
   */
  bare?: boolean;
  /** Height classes for the terminal screen (the exam shrinks it to fit a short window). */
  screenHeight?: string;
  /** A card shown in the middle of the blurred terminal after starting (the "lab complete" card). */
  overlay?: ReactNode;
  /** Floats in the top-right corner of the terminal while the lab runs (the live topology). */
  corner?: ReactNode;
  /**
   * Lessons: the "finish lab" command, which ends the lab and hands out the flag once every
   * task and every lesson question is done. Returns the lines to print under the command.
   */
  onFinish?: (device: string) => string[];
}) {
  const [active, setActive] = useState(fixedDevice ?? lab.startDevice);
  const [input, setInput] = useState("");
  const [histories, setHistories] = useState<Record<string, string[]>>({});
  const [historyIndex, setHistoryIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const touch = useTouchScreen();
  const [typing, setTyping] = useState(false);
  // Bottom edge of the visible screen (above the on-screen keyboard), for the key bar.
  const [visibleBottom, setVisibleBottom] = useState<number | null>(null);
  // Output still being "printed", like a real console: a ping shows its ! one at a time, and so on.
  const [playback, setPlayback] = useState<{ device: string; base: number; frames: Frame[]; step: number } | null>(null);

  const current = lab.devices[active] ? active : lab.startDevice;
  // A wireless controller can be configured from its CLI or its web GUI. The CCNA tests the
  // GUI, so a controller opens on its web GUI; other devices open on their command line.
  const [views, setViews] = useState<Record<string, "cli" | "gui">>({});
  const wlc = lab.devices[current]?.ios?.modelId === "9800";
  // (Until the controller has a privilege 15 account nobody can log in to the GUI, so it opens on the CLI.)
  const guiReady = wlc && !!lab.devices[current]?.ios?.cfg.users.some((user) => user.privilege === 15);
  const view = views[current] ?? (guiReady ? "gui" : "cli");
  const setView = (mode: "cli" | "gui") => setViews((previous) => ({ ...previous, [current]: mode }));
  const device = lab.device(current);
  // A PC's address is set in its IP settings window, like a real PC (no Windows commands needed).
  const pcSettings = device.kind === "pc" && device.pc?.role !== "ap";
  const gui = (wlc || pcSettings) && view === "gui";
  const prompt = lab.prompt(current);
  const secret = lab.isSecret(current);
  const playing = playback && playback.device === current ? playback : null;
  const screen = playing ? [...device.screen.slice(0, playing.base), ...playing.frames[playing.step].lines] : device.screen;

  // Show the next frame when its time comes; the prompt returns when the output is done.
  useEffect(() => {
    if (!playback) return;
    const next = playback.frames[playback.step + 1];
    if (!next) {
      const done = setTimeout(() => setPlayback(null), 0);
      return () => clearTimeout(done);
    }
    const timer = setTimeout(() => setPlayback((value) => (value ? { ...value, step: value.step + 1 } : value)), next.delay);
    return () => clearTimeout(timer);
  }, [playback]);

  /** Ctrl+C or Ctrl+Shift+6 (the IOS escape sequence): stop waiting and show the rest now. */
  function abort() {
    if (!playback) return false;
    stopPlayback();
    return true;
  }

  /** Show the rest of the output now; the packet on the live topology stops with it. */
  function stopPlayback() {
    setPlayback(null);
    lab.stopPing();
  }

  // Follow new output only while the student is at the bottom (or has just run a command), so
  // scrolling back through a long show run, or selecting text to copy, isn't yanked away.
  const stick = useRef(true);
  const lastLine = screen[screen.length - 1] ?? "";
  useEffect(() => {
    const element = screenRef.current;
    if (element && stick.current) element.scrollTop = element.scrollHeight;
  }, [screen.length, lastLine, current, prompt, input]);

  useEffect(() => {
    if (started) inputRef.current?.focus();
  }, [started]);

  // While typing on a phone, keep the key bar sitting just above the on-screen keyboard.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!touch || !typing || !viewport) return;
    const place = () => setVisibleBottom(viewport.offsetTop + viewport.height);
    const frame = requestAnimationFrame(place);
    viewport.addEventListener("resize", place);
    viewport.addEventListener("scroll", place);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", place);
      viewport.removeEventListener("scroll", place);
    };
  }, [touch, typing]);

  function switchDevice(id: string) {
    stopPlayback();
    setActive(id);
    setInput("");
    setHistoryIndex(-1);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function run() {
    if (playing) return; // like a real console, a new command waits until the output is done
    // The lesson's own command, answered by the lesson rather than the simulated device.
    if (onFinish && !secret && FINISH.test(input)) {
      const command = input;
      lab.print(current, onFinish(current), command);
      setHistories((previous) => ({ ...previous, [current]: [...(previous[current] ?? []), command] }));
      setInput("");
      setHistoryIndex(-1);
      onChange();
      return;
    }
    stick.current = true;
    const before = device.screen.length;
    const command = input;
    const pingBefore = lab.lastPing?.seq ?? 0;
    lab.submit(current, input);
    const after = lab.device(current).screen;
    const ping = lab.lastPing && lab.lastPing.seq !== pingBefore ? lab.lastPing : null;
    // Only when the command added to the screen (not after "clear" or a reload that replaced it).
    if (!secret && after.length > before) {
      // A ping's echoes take as long as the packet needs to cross the live topology and back.
      const frames = buildFrames(command, after.slice(before), ping ? { reply: replyTime(ping.path.length) } : {});
      if (frames.length > 1) {
        setPlayback({ device: current, base: before, frames, step: 0 });
        if (ping) lab.timePing(echoSchedule(frames));
      }
    }
    if (input.trim() && !secret) {
      setHistories((previous) => ({ ...previous, [current]: [...(previous[current] ?? []), input] }));
    }
    setInput("");
    setHistoryIndex(-1);
    onChange();
  }

  /** Context help for what's typed so far; false when "?" should just be typed. */
  function help() {
    if (secret || !lab.help(current, input)) return false;
    onChange();
    return true;
  }

  function complete() {
    setInput(lab.complete(current, input));
  }

  function endConfig() {
    lab.ctrlZ(current);
    setInput("");
    onChange();
  }

  function historyUp() {
    const history = histories[current] ?? [];
    if (!history.length || secret) return;
    const next = historyIndex < 0 ? history.length - 1 : Math.max(0, historyIndex - 1);
    setHistoryIndex(next);
    setInput(history[next]);
  }

  function historyDown() {
    const history = histories[current] ?? [];
    if (historyIndex < 0) return;
    const next = historyIndex + 1;
    setHistoryIndex(next >= history.length ? -1 : next);
    setInput(next >= history.length ? "" : history[next]);
  }

  /** Type text at the cursor (for keys that are hard to reach on a phone keyboard). */
  function insert(text: string) {
    const element = inputRef.current;
    const from = element?.selectionStart ?? input.length;
    const to = element?.selectionEnd ?? input.length;
    setInput(input.slice(0, from) + text + input.slice(to));
    requestAnimationFrame(() => element?.setSelectionRange(from + text.length, from + text.length));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      run();
      return;
    }

    if (playing && (event.key === "?" || event.key === "Tab")) {
      event.preventDefault();
      return;
    }

    if (event.key === "?") {
      if (help()) event.preventDefault();
      return;
    }

    if (event.key === "Tab") {
      event.preventDefault();
      complete();
      return;
    }

    if (event.ctrlKey && (event.key === "z" || event.key === "Z")) {
      event.preventDefault();
      endConfig();
      return;
    }

    if (event.ctrlKey && (event.key === "c" || event.key === "C") && !window.getSelection()?.toString()) {
      event.preventDefault();
      if (!abort()) setInput("");
      return;
    }

    // Ctrl+Shift+6: the Cisco escape sequence that stops a ping or traceroute.
    if (event.ctrlKey && event.shiftKey && (event.key === "^" || event.key === "6" || event.code === "Digit6")) {
      event.preventDefault();
      abort();
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      historyUp();
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      historyDown();
    }
  }

  function pressKey(id: KeyId) {
    if (id === "tab") complete();
    else if (id === "help") {
      if (!help()) insert("?");
    } else if (id === "up") historyUp();
    else if (id === "down") historyDown();
    else if (id === "ctrl-z") endConfig();
    else if (id === "ctrl-c") {
      if (!abort()) setInput("");
    }
    else insert(id);
  }

  const keyBar =
    touch && typing && started && visibleBottom !== null
      ? createPortal(
          <div
            role="toolbar"
            aria-label="Console keys"
            style={{ top: visibleBottom }}
            className="fixed inset-x-0 z-[80] -translate-y-full border-t border-white/10 bg-[#111a17]/95 px-2 py-1.5 backdrop-blur-md"
          >
            <div className="flex gap-1.5 overflow-x-auto">
              {KEYS.map((key) => (
                <button
                  key={key.id}
                  type="button"
                  aria-label={key.name}
                  // Act on touch-down and keep the keyboard open (no focus change).
                  onPointerDown={(event) => {
                    event.preventDefault();
                    pressKey(key.id);
                  }}
                  onMouseDown={(event) => event.preventDefault()}
                  className={`h-9 shrink-0 rounded-lg border border-white/10 bg-white/5 font-mono text-sm font-semibold text-emerald-200 active:bg-emerald-500 active:text-black ${
                    "wide" in key ? "px-3" : "w-9"
                  }`}
                >
                  {key.label}
                </button>
              ))}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <section className={bare ? "flex h-full min-w-0 flex-col overflow-hidden bg-[#0c0c0c]" : "min-w-0 overflow-hidden rounded-2xl border border-border bg-[#0b1110] shadow-xl"}>
      {!bare && (
      <>
      {/* Decoration only: dropped on short screens so the terminal keeps the room. */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#111a17] px-5 py-4 [@media(max-height:760px)]:hidden">
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          </div>
          <span className="text-xs font-medium text-white/70">PASSPATH DEVICE CONSOLE</span>
        </div>
        <span className="text-[0.625rem] tracking-wider text-emerald-400">SIMULATED LAB</span>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-white/10 bg-[#0e1714] px-5 py-3">
        {(tabs ?? lab.order).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => switchDevice(id)}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
              current === id
                ? "bg-emerald-500 text-black"
                : "border border-white/10 text-white/65 hover:border-emerald-500/50 hover:text-white"
            }`}
          >
            {lab.displayName(id)}
          </button>
        ))}
        <span className="ml-auto flex items-center gap-3 self-center text-[0.625rem] text-white/40">
          {(wlc || pcSettings) && (
            <span className="inline-flex overflow-hidden rounded-lg border border-white/15">
              {(["cli", "gui"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setView(mode);
                    if (mode === "cli") requestAnimationFrame(() => inputRef.current?.focus());
                  }}
                  className={`px-3 py-1 text-[0.625rem] font-semibold transition ${view === mode ? "bg-sky-500 text-black" : "text-white/60 hover:text-white"}`}
                >
                  {mode === "cli" ? (wlc ? "CLI" : "Command Prompt") : wlc ? "Web GUI" : "IP settings"}
                </button>
              ))}
            </span>
          )}
          {pcSettings
            ? null
            : device.pc?.role === "ap"
            ? "Catalyst 9120 lightweight AP (configured from the controller)"
            : device.pc?.role === "wifi"
              ? "Windows Command Prompt · Wi-Fi"
              : device.kind === "pc"
                ? "Windows Command Prompt"
                : MODELS[device.ios!.modelId].label}
        </span>
      </div>

      </>
      )}

      <div className={bare ? "relative min-h-0 flex-1" : "relative"}>
        {gui && started && (
          <div className={`absolute inset-0 z-10 ${screenHeight}`}>
            {wlc ? <WlcGui lab={lab} deviceId={current} onChange={onChange} /> : <PcIpSettings key={current} lab={lab} deviceId={current} onChange={onChange} />}
          </div>
        )}
        <div
          ref={screenRef}
          data-lab-screen
          style={TERMINAL_FONT}
          aria-hidden={!started || !!overlay}
          className={`${screenHeight} overflow-y-auto p-5 text-xs leading-5 text-emerald-100/90 transition sm:p-6 sm:text-[0.8125rem] ${
            started && !overlay ? "cursor-text select-text" : "pointer-events-none select-none blur-[3px]"
          }`}
          onScroll={(event) => {
            const element = event.currentTarget;
            stick.current = element.scrollHeight - element.scrollTop - element.clientHeight < 24;
          }}
          onClick={() => {
            if (!window.getSelection()?.toString()) inputRef.current?.focus();
          }}
        >
          {screen.map((line, index) => (
            <div key={index} className="min-h-5 whitespace-pre-wrap break-all">
              {line}
            </div>
          ))}

          {/* A long prompt (such as the setup dialog's question) wraps, and the input then starts on
              the next line instead of shrinking to nothing on a narrow screen. */}
          <div className={`flex min-h-5 flex-wrap items-center ${playing ? "opacity-0" : ""}`}>
            <span className="whitespace-pre-wrap break-words text-emerald-300">{prompt}</span>
            {/* At a password prompt a real device echoes nothing and the cursor stays put, so the
                input's own caret is hidden and this one stands still while you type. */}
            {secret && typing && <span aria-hidden className="h-[1.1em] w-px shrink-0 animate-pulse bg-emerald-300" />}
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => {
                // Typing brings the prompt back into view, like a real terminal.
                stick.current = true;
                setInput(event.target.value);
              }}
              onKeyDown={handleKeyDown}
              onFocus={() => setTyping(true)}
              onBlur={() => setTyping(false)}
              style={TERMINAL_FONT}
              className={`min-w-[10ch] flex-1 border-0 bg-transparent p-0 text-xs outline-none ring-0 focus:ring-0 sm:text-[0.8125rem] ${
                secret ? "text-transparent caret-transparent selection:bg-transparent" : "text-white caret-emerald-300"
              }`}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              disabled={!started || !!overlay}
              aria-label={`${device.label} console input`}
            />
          </div>
        </div>

        {started && !overlay && !gui && corner}
        {started && overlay && <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-[#0b1110]/60 p-6">{overlay}</div>}

        {!started && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0b1110]/60 p-6">
            <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#111a17]/95 p-6 text-center shadow-2xl">
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[0.625rem] font-semibold tracking-widest text-emerald-300">
                {lab.spec.level} LAB
              </span>
              <h3 className="mt-4 text-lg font-semibold text-white">{lab.spec.title}</h3>
              <p className="mt-2 text-xs leading-5 text-white/60">
                <GlossaryText text={lab.spec.summary} />
              </p>
              <p className="mt-3 text-[0.6875rem] text-white/40">
                {lab.order.filter((id) => lab.device(id).kind !== "pc").length} network devices ·{" "}
                {lab.order.filter((id) => lab.device(id).kind === "pc").length} PCs · {lab.spec.tasks.length} tasks
              </p>
              <button
                type="button"
                onClick={onStart}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-black transition hover:bg-emerald-400"
              >
                <span aria-hidden>▶</span> Start lab
              </button>
            </div>
          </div>
        )}
      </div>

      {!bare && (
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#111a17] px-5 py-3">
        <span className="text-[0.625rem] text-white/40">
          {playing
            ? touch
              ? "Output still printing: tap ^C to stop waiting"
              : "Output still printing: Ctrl+C or Ctrl+Shift+6 to stop waiting"
            : touch
              ? "Tab, ?, history and Ctrl keys are in the bar above your keyboard"
              : "Enter: run · ?: help · Tab: complete · ↑/↓: history · Ctrl+Z: end"}
        </span>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/contact?type=problem&from=${encodeURIComponent(`/labs/${lab.spec.id} · ${lab.spec.title} · ${lab.displayName(current)}`)}`}
            className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/60 transition hover:border-emerald-500/50 hover:text-emerald-300"
          >
            Report a problem
          </Link>
          <button
            type="button"
            onClick={() => {
              stopPlayback();
              lab.clearScreen(current);
              onChange();
              inputRef.current?.focus();
            }}
            className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/60 transition hover:border-emerald-500/50 hover:text-emerald-300"
          >
            Clear screen
          </button>
          <button
            type="button"
            onClick={() => {
              stopPlayback();
              setHistories({});
              setInput("");
              onReset();
            }}
            className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/60 transition hover:border-red-400/50 hover:text-red-300"
          >
            Reset lab
          </button>
        </div>
      </div>
      )}
      {keyBar}
    </section>
  );
}
