"use client";

import { useRef, useState, type KeyboardEvent, type ClipboardEvent } from "react";
import {
  completeInput, createDeviceState, executeCommand, getContextHelp, getPrompt,
  type CiscoPlatform, type DeviceState,
} from "@/lib/networking/ios-engine";
import { DEFAULT_LAB_LINKS, simulatePcPing, simulateRouterPing, getTopologySummary, type LabTopology } from "@/lib/networking/topology-engine";

type DeviceTab = "PC" | "Router" | "L2 Switch" | "L3 Switch";
type HistoryEntry = { prompt: string; command: string; lines: string[]; error?: boolean };
const deviceProfiles: Record<Exclude<DeviceTab, "PC">, CiscoPlatform> = {
  Router: "router", "L2 Switch": "switch-l2", "L3 Switch": "switch-l3",
};

export function NetworkingTerminal() {
  const [device, setDevice] = useState<DeviceTab>("Router");
  const [devices, setDevices] = useState<Record<string, DeviceState>>(() => ({
    Router: createDeviceState("router"),
    "L2 Switch": createDeviceState("switch-l2"),
    "L3 Switch": createDeviceState("switch-l3"),
  }));
  const [pcConfig, setPcConfig] = useState({ address: "192.168.1.10", mask: "255.255.255.0", gateway: "192.168.1.1", vlan: 1, connected: true });
  const topology: LabTopology = { devices, pc: pcConfig, links: DEFAULT_LAB_LINKS };
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [commands, setCommands] = useState<string[]>([]);
  const [commandIndex, setCommandIndex] = useState(-1);
  const [helpLines, setHelpLines] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const terminalRef = useRef<HTMLDivElement>(null);

  const state = device === "PC" ? null : devices[device];
  const prompt = device === "PC" ? "C:\\>" : getPrompt(state!);
  const mode = state?.mode ?? "windows";


  function updateDevice(next: DeviceTab) {
    setDevice(next);
    setInput("");
    setHistory([]);
    setHelpLines([]);
    setCommandIndex(-1);
  }

  function runCommand(value: string) {
    const command = value.trim();
    if (!command) return;
    if (["clear", "cls"].includes(command.toLowerCase())) {
      setHistory([]);
      setInput("");
      setHelpLines([]);
      return;
    }

    if (device === "PC") {
      const lower = command.toLowerCase();
      let lines: string[] = [];
      let error = false;
      if (lower === "help" || lower === "help /?") {
        lines = ["For more information on a command, type HELP <command>.", "  ipconfig       Display IP configuration", "  ping           Test network connectivity", "  cls            Clear the screen"];
      } else if (lower === "ipconfig" || lower === "ipconfig /all") {
        lines = ["Windows IP Configuration", "", "Ethernet adapter Ethernet:", `   IPv4 Address. . . . . . . . . . . : ${pcConfig.address}`, `   Subnet Mask . . . . . . . . . . . : ${pcConfig.mask}`, `   Default Gateway . . . . . . . . . : ${pcConfig.gateway || "0.0.0.0"}`];
      } else {
        const ping = lower.match(/^ping\s+([\w.-]+)$/);
        if (ping) lines = simulatePcPing(topology, ping[1]);
        else { lines = [`'${command}' is not recognized as an internal or external command.`]; error = true; }
      }
      setHistory(old => [...old, { prompt, command, lines, error }]);
    } else {
      const ping = command.trim().match(/^ping\s+([\d.]+)$/i);
      if (ping) { const lines = simulateRouterPing(topology, device, ping[1]); setHistory(old => [...old, { prompt, command, lines }]); setCommands(old => [...old, command]); setInput(""); setHelpLines([]); return; }
      const result = executeCommand(command, state!);
      setDevices(old => ({ ...old, [device]: result.state }));
      setHistory(old => [...old, { prompt, command, lines: result.lines, error: result.error }]);
    }
    setCommands(old => [...old, command]);
    setCommandIndex(-1);
    setInput("");
    setHelpLines([]);
    requestAnimationFrame(() => { const terminal = terminalRef.current; if (terminal) terminal.scrollTop = terminal.scrollHeight; });
  }

  function onPaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData("text");
    if (!pasted.includes("\n") && !pasted.includes("\r")) return;
    event.preventDefault();
    const batch = pasted.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    let nextDevices = devices;
    let nextHistory = [...history];
    let nextCommands = [...commands];
    let nextPrompt = prompt;
    for (const command of batch) {
      if (device === "PC") {
        const lower = command.toLowerCase();
        let lines: string[];
        let error = false;
        if (lower === "ipconfig" || lower === "ipconfig /all") lines = ["Windows IP Configuration", "", "Ethernet adapter Ethernet:", `   IPv4 Address. . . . . . . . . . . : ${pcConfig.address}`, `   Subnet Mask . . . . . . . . . . . : ${pcConfig.mask}`, `   Default Gateway . . . . . . . . . : ${pcConfig.gateway || "0.0.0.0"}`];
        else if (lower.startsWith("ping ")) lines = simulatePcPing(topology, command.slice(5).trim());
        else { lines = [`'${command}' is not recognized as an internal or external command.`]; error = true; }
        nextHistory.push({ prompt: nextPrompt, command, lines, error });
      } else {
        const result = executeCommand(command, nextDevices[device]);
        nextHistory.push({ prompt: nextPrompt, command, lines: result.lines, error: result.error });
        nextDevices = { ...nextDevices, [device]: result.state };
        nextPrompt = result.prompt;
      }
      nextCommands.push(command);
    }
    setDevices(nextDevices); setHistory(nextHistory); setCommands(nextCommands);
    setInput(""); setHelpLines([]); setCommandIndex(-1);
    requestAnimationFrame(() => { const terminal = terminalRef.current; if (terminal) terminal.scrollTop = terminal.scrollHeight; });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      runCommand(input);
      return;
    }
    if (device !== "PC" && (event.key === "?" || (event.key === "/" && event.shiftKey) || (event.code === "Slash" && event.shiftKey))) {
      event.preventDefault();
      setHelpLines(getContextHelp(input + "?", state!));
      return;
    }
    if (device !== "PC" && event.key === "Tab") {
      event.preventDefault();
      const result = completeInput(input, state!);
      if (result.matches.length === 1) {
        setInput(result.value);
        setHelpLines([]);
      } else if (result.matches.length > 1) {
        setHelpLines(result.matches);
      }
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!commands.length) return;
      const next = commandIndex < 0 ? commands.length - 1 : Math.max(0, commandIndex - 1);
      setCommandIndex(next);
      setInput(commands[next]);
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (commandIndex < 0) return;
      const next = commandIndex + 1;
      setCommandIndex(next);
      setInput(next >= commands.length ? "" : commands[next]);
    }
  }

  const suggested = device === "PC"
    ? ["ipconfig", "ipconfig /all", "ping 192.168.1.1", "help"]
    : mode === "user"
      ? ["enable", "show ?", "ping 192.168.1.1"]
      : mode === "privileged"
        ? ["configure terminal", "show ip interface brief", "show running-config", "show ip route"]
        : mode === "global"
          ? ["hostname Branch-R1", "interface gigabitethernet1/0/1", "vlan 10", "ip routing", "router ospf 1"]
          : mode === "interface"
            ? ["description Uplink", "no shutdown", "ip address 192.168.1.1 255.255.255.0", "switchport mode access", "switchport access vlan 10"]
            : ["name USERS", "exit", "end"];

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
      <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-[#0b1110] shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#111a17] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-red-400" /><span className="h-2.5 w-2.5 rounded-full bg-amber-400" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /></div>
            <span className="text-xs font-medium text-white/70">CERTPATH DEVICE CONSOLE</span>
          </div>
          <span className="text-[10px] tracking-wider text-emerald-400">SIMULATED LAB</span>
        </div>
        <div className="flex flex-wrap gap-2 border-b border-white/10 bg-[#0e1714] px-5 py-3">
          {(["PC", "Router", "L2 Switch", "L3 Switch"] as DeviceTab[]).map(item => (
            <button key={item} type="button" onClick={() => updateDevice(item)} className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${device === item ? "bg-emerald-500 text-black" : "border border-white/10 text-white/65 hover:border-emerald-500/50 hover:text-white"}`}>{item}</button>
          ))}
          <span className="ml-auto self-center text-[10px] text-white/40">{device === "PC" ? "Windows Command Prompt" : `Cisco IOS · ${String(mode).toUpperCase()} MODE`}</span>
        </div>
        <div ref={terminalRef} className="h-[520px] overflow-y-auto overscroll-contain p-5 font-mono text-xs leading-6 text-emerald-100 sm:p-6 sm:text-sm" onClick={() => inputRef.current?.focus()}>
          <p className="text-emerald-400">CERTPATH Networking Lab</p>
          <p className="mb-5 text-white/50">{device === "PC" ? "Windows command prompt simulation." : "Cisco IOS-style CLI. Use ? for contextual help, Tab for completion, and abbreviated commands where unambiguous."}</p>
          {history.map((entry, index) => <div key={index} className="mb-4">
            <p className="break-all"><span className="text-emerald-400">{entry.prompt}</span>{" "}<span className="text-white">{entry.command}</span></p>
            <div className={`whitespace-pre-wrap break-words ${entry.error ? "text-amber-300" : "text-emerald-100/85"}`}>{entry.lines.map((line, i) => <p key={i} className="min-h-5">{line || "\u00a0"}</p>)}</div>
          </div>)}
          {helpLines.length > 0 && <div className="mb-3 whitespace-pre-wrap text-emerald-200">{helpLines.map((line, i) => <p key={i}>{line}</p>)}</div>}
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-emerald-400">{prompt}</span>
            <input ref={inputRef} value={input} onChange={e => { setInput(e.target.value); setHelpLines([]); }} onKeyDown={onKeyDown} onPaste={onPaste} className="min-w-0 flex-1 border-0 bg-transparent text-white outline-none ring-0 placeholder:text-white/25 focus:ring-0" placeholder={device === "PC" ? "C:\\> command" : `${prompt} command`} autoComplete="off" spellCheck={false} aria-label="Enter a simulated device command" />
            <span className="animate-pulse text-emerald-400">▋</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#111a17] px-5 py-3">
          <span className="text-[10px] text-white/40">Enter: execute · ↑/↓: history · Tab: complete · ?: IOS help · Paste: run multiline commands</span>
          <button type="button" onClick={() => { setHistory([]); setInput(""); setHelpLines([]); }} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/60 transition hover:border-emerald-500/50 hover:text-emerald-300">Clear terminal</button>
        </div>
      </section>
      <aside className="space-y-5">
        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs font-semibold tracking-widest text-emerald-500">DEVICE REFERENCE</p>
          <h2 className="mt-2 text-lg font-semibold">{device} commands</h2>
          <p className="mt-1 text-xs leading-5 text-muted">Suggestions change with the selected device and IOS mode.</p>
          <div className="mt-5 space-y-2">{suggested.map(command => <button key={command} type="button" onClick={() => { setInput(command); inputRef.current?.focus(); }} className="w-full rounded-xl border border-border bg-surface-secondary/60 p-3 text-left transition hover:border-emerald-500/50"><code className="block break-all text-xs font-semibold text-emerald-600 dark:text-emerald-300">{command}</code></button>)}</div>
        </div>
        {state && <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs font-semibold tracking-widest text-emerald-500">DEVICE STATE</p>
          <div className="mt-3 space-y-2 text-xs text-muted">
            <p>Hostname: <code>{state.hostname}</code></p>
            <p>Platform: <code>{state.platform}</code></p>
            <p>Interfaces: <code>{Object.keys(state.interfaces).length}</code></p>
            <p>VLANs: <code>{Object.keys(state.vlans).join(", ")}</code></p>
            <p>IP routing: <code>{state.ipRouting ? "enabled" : "disabled"}</code></p>
            <p>Static routes: <code>{state.routes.length}</code></p>
            <p>OSPF: <code>{state.ospf.enabled ? "enabled" : "disabled"}</code></p>
            <p>Operational links: <code>{getTopologySummary(topology).filter(link => link.operational).length}/{topology.links.length}</code></p>
          </div>
        </div>}
        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4">
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">SIMULATION NOTICE</p>
          <p className="mt-2 text-xs leading-5 text-muted">This is a learning simulator, not Cisco IOS software. Commands modify simulated device state only. No real network traffic is sent.</p>
        </div>
      </aside>
    </div>
  );
}
