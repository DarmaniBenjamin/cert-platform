"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Lab } from "@/lib/netsim/lab";
import { MODELS } from "@/lib/netsim/catalog";

const TERMINAL_FONT = {
  fontFamily: 'var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};

export function LabConsole({
  lab,
  onChange,
  started,
  onStart,
  onReset,
}: {
  lab: Lab;
  onChange: () => void;
  started: boolean;
  onStart: () => void;
  onReset: () => void;
}) {
  const [active, setActive] = useState(lab.startDevice);
  const [input, setInput] = useState("");
  const [histories, setHistories] = useState<Record<string, string[]>>({});
  const [historyIndex, setHistoryIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);

  const current = lab.devices[active] ? active : lab.startDevice;
  const device = lab.device(current);
  const prompt = lab.prompt(current);
  const secret = lab.isSecret(current);

  useEffect(() => {
    const element = screenRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  });

  useEffect(() => {
    if (started) inputRef.current?.focus();
  }, [started]);

  function switchDevice(id: string) {
    setActive(id);
    setInput("");
    setHistoryIndex(-1);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const history = histories[current] ?? [];

    if (event.key === "Enter") {
      event.preventDefault();
      lab.submit(current, input);
      if (input.trim() && !secret) {
        setHistories((previous) => ({ ...previous, [current]: [...(previous[current] ?? []), input] }));
      }
      setInput("");
      setHistoryIndex(-1);
      onChange();
      return;
    }

    if (event.key === "?" && !secret) {
      if (lab.help(current, input)) {
        event.preventDefault();
        onChange();
      }
      return;
    }

    if (event.key === "Tab") {
      event.preventDefault();
      setInput(lab.complete(current, input));
      return;
    }

    if (event.ctrlKey && (event.key === "z" || event.key === "Z")) {
      event.preventDefault();
      lab.ctrlZ(current);
      setInput("");
      onChange();
      return;
    }

    if (event.ctrlKey && (event.key === "c" || event.key === "C") && !window.getSelection()?.toString()) {
      event.preventDefault();
      setInput("");
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!history.length || secret) return;
      const next = historyIndex < 0 ? history.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(next);
      setInput(history[next]);
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (historyIndex < 0) return;
      const next = historyIndex + 1;
      setHistoryIndex(next >= history.length ? -1 : next);
      setInput(next >= history.length ? "" : history[next]);
    }
  }

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-[#0b1110] shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#111a17] px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          </div>
          <span className="text-xs font-medium text-white/70">PACKETWISE DEVICE CONSOLE</span>
        </div>
        <span className="text-[10px] tracking-wider text-emerald-400">SIMULATED LAB</span>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-white/10 bg-[#0e1714] px-5 py-3">
        {lab.order.map((id) => (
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
        <span className="ml-auto self-center text-[10px] text-white/40">
          {device.kind === "pc" ? "Windows Command Prompt" : MODELS[device.ios!.modelId].label}
        </span>
      </div>

      <div className="relative">
        <div
          ref={screenRef}
          style={TERMINAL_FONT}
          aria-hidden={!started}
          className={`h-[560px] overflow-y-auto p-5 text-xs leading-5 text-emerald-100/90 transition sm:p-6 sm:text-[13px] ${
            started ? "" : "pointer-events-none select-none blur-[3px]"
          }`}
          onClick={() => {
            if (!window.getSelection()?.toString()) inputRef.current?.focus();
          }}
        >
          {device.screen.map((line, index) => (
            <div key={index} className="min-h-5 whitespace-pre-wrap break-all">
              {line}
            </div>
          ))}

          <div className="flex min-h-5 items-center">
            <span className="whitespace-pre text-emerald-300">{prompt}</span>
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              style={TERMINAL_FONT}
              className={`min-w-0 flex-1 border-0 bg-transparent p-0 text-xs outline-none ring-0 focus:ring-0 sm:text-[13px] ${
                secret ? "text-transparent caret-emerald-300" : "text-white caret-emerald-300"
              }`}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              disabled={!started}
              aria-label={`${device.label} console input`}
            />
          </div>
        </div>

        {!started && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0b1110]/60 p-6">
            <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#111a17]/95 p-6 text-center shadow-2xl">
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[10px] font-semibold tracking-widest text-emerald-300">
                {lab.spec.level} LAB
              </span>
              <h3 className="mt-4 text-lg font-semibold text-white">{lab.spec.title}</h3>
              <p className="mt-2 text-xs leading-5 text-white/60">{lab.spec.summary}</p>
              <p className="mt-3 text-[11px] text-white/40">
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

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#111a17] px-5 py-3">
        <span className="text-[10px] text-white/40">Enter: run · ?: help · Tab: complete · ↑/↓: history · Ctrl+Z: end</span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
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
    </section>
  );
}
