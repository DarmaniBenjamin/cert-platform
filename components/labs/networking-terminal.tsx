"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Lab } from "@/lib/netsim/lab";

const TERMINAL_FONT = {
  fontFamily: 'var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
};

const QUICK_COMMANDS: Record<"pc" | "router" | "switch", string[]> = {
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
  switch: [
    "enable",
    "configure terminal",
    "vlan 10",
    "interface fastethernet0/1",
    "switchport mode access",
    "switchport access vlan 10",
    "show vlan brief",
    "show interfaces status",
    "show mac address-table",
  ],
};

export function NetworkingTerminal() {
  const [lab, setLab] = useState(() => new Lab());
  const [active, setActive] = useState("router");
  const [input, setInput] = useState("");
  const [, setVersion] = useState(0);
  const [histories, setHistories] = useState<Record<string, string[]>>({});
  const [historyIndex, setHistoryIndex] = useState(-1);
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

  function resetLab() {
    setLab(new Lab());
    setHistories({});
    setHistoryIndex(-1);
    setInput("");
    inputRef.current?.focus();
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-[#0b1110] shadow-xl">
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
            const item = lab.device(id);
            const hostname = lab.hostname(id);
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
                {item.label}
                {item.kind !== "pc" && hostname !== item.label ? ` · ${hostname}` : ""}
              </button>
            );
          })}
          <span className="ml-auto self-center text-[10px] text-white/40">
            {device.kind === "pc"
              ? "Windows Command Prompt"
              : device.kind === "router"
                ? "Cisco 2911 · IOS 15.1"
                : "Catalyst 2960 · IOS 15.0"}
          </span>
        </div>

        <div
          ref={screenRef}
          style={TERMINAL_FONT}
          className="h-[520px] overflow-y-auto p-5 text-xs leading-5 text-emerald-100/90 sm:p-6 sm:text-[13px]"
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
              autoFocus
              aria-label={`${device.label} console input`}
            />
          </div>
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
              onClick={resetLab}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/60 transition hover:border-red-400/50 hover:text-red-300"
            >
              Reset lab
            </button>
          </div>
        </div>
      </section>

      <aside className="space-y-5">
        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs font-semibold tracking-widest text-emerald-500">LAB TOPOLOGY</p>
          <div style={TERMINAL_FONT} className="mt-4 space-y-2 text-[11px] leading-5 text-muted">
            <p>
              <span className="text-foreground">{lab.hostname("router")}</span> Gi0/0 ── Gi0/1{" "}
              <span className="text-foreground">{lab.hostname("switch")}</span>
            </p>
            <p>
              <span className="text-foreground">PC1</span> Fa0 ── Fa0/1 <span className="text-foreground">{lab.hostname("switch")}</span>
            </p>
            <p>
              <span className="text-foreground">PC2</span> Fa0 ── Fa0/2 <span className="text-foreground">{lab.hostname("switch")}</span>
            </p>
          </div>
          <div className="mt-4 space-y-1 border-t border-border pt-4 text-xs text-muted">
            <p>PC1: <code>{lab.device("pc1").pc!.ip || "no IP"}</code></p>
            <p>PC2: <code>{lab.device("pc2").pc!.ip || "no IP"}</code></p>
            <p>Gateway: <code>{lab.device("pc1").pc!.gateway || "not set"}</code></p>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs font-semibold tracking-widest text-emerald-500">QUICK COMMANDS</p>
          <p className="mt-1 text-xs leading-5 text-muted">Click to place a command on the prompt.</p>
          <div className="mt-4 space-y-2">
            {QUICK_COMMANDS[device.kind].map((command) => (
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
  );
}
