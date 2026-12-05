"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Lab } from "@/lib/netsim/lab";
import { LABS, findLab } from "@/lib/netsim/labs";
import { MODELS } from "@/lib/netsim/catalog";

const TERMINAL_FONT = {
  fontFamily: 'var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};

const QUICK_COMMANDS: Record<"pc" | "router" | "l2switch" | "l3switch", string[]> = {
  pc: ["ipconfig", "ipconfig /all", "ping 192.168.1.1", "tracert 192.168.1.1", "arp -a"],
  router: [
    "enable",
    "configure terminal",
    "interface gigabitethernet0/0",
    "ip address 192.168.1.1 255.255.255.0",
    "no shutdown",
    "show ip interface brief",
    "show running-config",
    "show ip route",
    "copy running-config startup-config",
  ],
  l2switch: [
    "enable",
    "configure terminal",
    "vlan 10",
    "interface fastethernet0/1",
    "switchport mode access",
    "switchport access vlan 10",
    "interface gigabitethernet0/1",
    "switchport mode trunk",
    "show vlan brief",
    "show interfaces trunk",
    "show mac address-table",
  ],
  l3switch: [
    "enable",
    "configure terminal",
    "ip routing",
    "vlan 10",
    "interface vlan 10",
    "ip address 192.168.10.1 255.255.255.0",
    "interface gigabitethernet1/0/24",
    "no switchport",
    "show ip route",
    "show interfaces status",
    "show vlan brief",
  ],
};

export function NetworkingTerminal() {
  const [lab, setLab] = useState(() => new Lab(LABS[0]));
  const [active, setActive] = useState(() => LABS[0].start ?? LABS[0].devices[0].id);
  const [input, setInput] = useState("");
  const [, setVersion] = useState(0);
  const [histories, setHistories] = useState<Record<string, string[]>>({});
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [started, setStarted] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);

  const device = lab.device(active);
  const prompt = lab.prompt(active);
  const secret = lab.isSecret(active);
  const refresh = () => setVersion((value) => value + 1);

  useEffect(() => {
    const element = screenRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  });

  function switchDevice(id: string) {
    setActive(id);
    setInput("");
    setHistoryIndex(-1);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function submit(value: string) {
    lab.submit(active, value);
    if (value.trim() && !secret) {
      setHistories((previous) => ({ ...previous, [active]: [...(previous[active] ?? []), value] }));
    }
    setInput("");
    setHistoryIndex(-1);
    refresh();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const history = histories[active] ?? [];

    if (event.key === "Enter") {
      event.preventDefault();
      submit(input);
      return;
    }

    if (event.key === "?" && !secret) {
      if (lab.help(active, input)) {
        event.preventDefault();
        refresh();
      }
      return;
    }

    if (event.key === "Tab") {
      event.preventDefault();
      setInput(lab.complete(active, input));
      return;
    }

    if (event.ctrlKey && (event.key === "z" || event.key === "Z")) {
      event.preventDefault();
      lab.ctrlZ(active);
      setInput("");
      refresh();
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

  function loadLab(id: string) {
    const next = new Lab(findLab(id));
    setLab(next);
    setActive(next.startDevice);
    setHistories({});
    setHistoryIndex(-1);
    setInput("");
    if (id !== lab.spec.id) setStarted(false);
    else inputRef.current?.focus();
  }

  function startLab() {
    setStarted(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  const quickKey = device.kind === "pc" ? "pc" : device.ios!.family;

  return (
    <div className="space-y-6">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {LABS.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => loadLab(item.id)}
          className={`rounded-2xl border p-4 text-left transition ${
            lab.spec.id === item.id
              ? "border-emerald-500 bg-emerald-500/10"
              : "border-border bg-surface hover:border-emerald-500/50"
          }`}
        >
          <span className="text-[10px] font-semibold tracking-widest text-emerald-500">{item.level}</span>
          <p className="mt-1 text-sm font-semibold">{item.title}</p>
          <p className="mt-1 text-xs leading-5 text-muted">{item.summary}</p>
        </button>
      ))}
    </div>
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <section className="min-w-0 self-start overflow-hidden rounded-2xl border border-border bg-[#0b1110] shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#111a17] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </div>
            <span className="text-xs font-medium text-white/70">CERTPATH DEVICE CONSOLE</span>
          </div>
          <span className="text-[10px] tracking-wider text-emerald-400">SIMULATED LAB</span>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-white/10 bg-[#0e1714] px-5 py-3">
          {lab.order.map((id) => {
            return (
              <button
                key={id}
                type="button"
                onClick={() => switchDevice(id)}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  active === id
                    ? "bg-emerald-500 text-black"
                    : "border border-white/10 text-white/65 hover:border-emerald-500/50 hover:text-white"
                }`}
              >
                {lab.displayName(id)}
              </button>
            );
          })}
          <span className="ml-auto self-center text-[10px] text-white/40">
            {device.kind === "pc" ? "Windows Command Prompt" : MODELS[device.ios!.modelId].label}
          </span>
        </div>

        <div className="relative">
        <div
          ref={screenRef}
          style={TERMINAL_FONT}
          aria-hidden={!started}
          className={`h-[520px] overflow-y-auto p-5 text-xs leading-5 text-emerald-100/90 transition sm:p-6 sm:text-[13px] ${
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
              className={`min-w-0 flex-1 border-0 bg-transparent p-0 text-xs outline-none sm:text-[13px] ring-0 focus:ring-0 ${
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
                {lab.order.filter((id) => lab.device(id).kind === "pc").length} PCs · {lab.spec.objectives.length} objectives
              </p>
              <button
                type="button"
                onClick={startLab}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-black transition hover:bg-emerald-400"
              >
                <span aria-hidden>▶</span> Start lab
              </button>
            </div>
          </div>
        )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#111a17] px-5 py-3">
          <span className="text-[10px] text-white/40">
            Enter: run · ?: help · Tab: complete · ↑/↓: history · Ctrl+Z: end
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                lab.clearScreen(active);
                refresh();
                inputRef.current?.focus();
              }}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/60 transition hover:border-emerald-500/50 hover:text-emerald-300"
            >
              Clear screen
            </button>
            <button
              type="button"
              onClick={() => loadLab(lab.spec.id)}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/60 transition hover:border-red-400/50 hover:text-red-300"
            >
              Reset lab
            </button>
          </div>
        </div>
      </section>

      <aside className="space-y-5">
        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs font-semibold tracking-widest text-emerald-500">LAB OBJECTIVES</p>
          <ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-5 text-muted">
            {lab.spec.objectives.map((objective) => (
              <li key={objective}>{objective}</li>
            ))}
          </ol>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs font-semibold tracking-widest text-emerald-500">LAB TOPOLOGY</p>
          <div style={TERMINAL_FONT} className="mt-4 space-y-2 text-[11px] leading-5 text-muted">
            {lab.cabling().map((cable, index) => (
              <p key={index}>
                <span className="text-foreground">{cable.a}</span> {cable.aIf} ── {cable.bIf}{" "}
                <span className="text-foreground">{cable.b}</span>
              </p>
            ))}
          </div>
          <div className="mt-4 space-y-1 border-t border-border pt-4 text-xs text-muted">
            {lab.order
              .filter((id) => lab.device(id).kind === "pc")
              .map((id) => {
                const host = lab.device(id).pc!;
                return (
                  <p key={id}>
                    {host.hostname}: <code>{host.ip || "no IP"}</code> gw <code>{host.gateway || "none"}</code>
                  </p>
                );
              })}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs font-semibold tracking-widest text-emerald-500">QUICK COMMANDS</p>
          <p className="mt-1 text-xs leading-5 text-muted">Click to place a command on the prompt.</p>
          <div className="mt-4 space-y-2">
            {QUICK_COMMANDS[quickKey].map((command) => (
              <button
                key={command}
                type="button"
                onClick={() => {
                  setInput(command);
                  inputRef.current?.focus();
                }}
                className="w-full rounded-xl border border-border bg-surface-secondary/60 px-3 py-2 text-left transition hover:border-emerald-500/50"
              >
                <code className="block break-all text-xs font-semibold text-emerald-600 dark:text-emerald-300">{command}</code>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4">
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">SIMULATION NOTICE</p>
          <p className="mt-2 text-xs leading-5 text-muted">
            Devices are simulated in your browser. No real network traffic or device configuration is performed.
          </p>
        </div>
      </aside>
    </div>
    </div>
  );
}
