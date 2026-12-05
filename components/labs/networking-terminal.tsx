"use client";

import { useRef, useState, type KeyboardEvent } from "react";

type Device = "PC" | "Router" | "Switch";
type Entry = { command: string; output: string[]; error?: boolean };

type NetworkState = {
  hostname: string;
  routerIp: string;
  subnet: string;
  interfaceUp: boolean;
  pcIp: string;
  pcGateway: string;
  switchVlan: number;
};

const initialNetwork: NetworkState = {
  hostname: "Router",
  routerIp: "192.168.1.1",
  subnet: "255.255.255.0",
  interfaceUp: true,
  pcIp: "192.168.1.10",
  pcGateway: "192.168.1.1",
  switchVlan: 1,
};

const iosCommands = [
  "enable",
  "disable",
  "configure terminal",
  "show version",
  "show running-config",
  "show startup-config",
  "show ip interface brief",
  "show interfaces",
  "show ip route",
  "show vlan brief",
  "show mac address-table",
  "hostname",
  "interface",
  "ip address",
  "no shutdown",
  "shutdown",
  "description",
  "exit",
  "end",
  "write memory",
  "copy running-config startup-config",
  "ping",
  "traceroute",
  "clear",
];

function abbreviate(command: string, input: string) {
  const words = command.toLowerCase().split(" ");
  const typed = input.toLowerCase().trim().split(/\s+/);
  if (typed.length > words.length) return false;
  return typed.every((word, index) => words[index]?.startsWith(word));
}

function completeCommand(input: string, commands: string[]) {
  const parts = input.split(" ");
  const current = parts[parts.length - 1].toLowerCase();
  const matches = commands.filter((command) => {
    const words = command.split(" ");
    const prefix = parts.slice(0, -1).join(" ").toLowerCase();
    return (
      words.length === parts.length &&
      words.slice(0, -1).join(" ") === prefix &&
      words[words.length - 1].startsWith(current)
    );
  });

  if (matches.length === 1) {
    parts[parts.length - 1] = matches[0].split(" ").at(-1)!;
    return { input: parts.join(" "), matches };
  }

  return { input, matches };
}

function getPrompt(device: Device, mode: string, network: NetworkState) {
  if (device === "PC") return "C:\\>";
  const name = network.hostname;
  if (mode === "privileged") return `${name}#`;
  if (mode === "config") return `${name}(config)#`;
  if (mode === "interface") return `${name}(config-if)#`;
  return `${name}>`;
}

function iosHelp(input: string, mode: string, device: Device) {
  const root = mode === "user"
    ? ["enable", "exit", "ping", "show"]
    : mode === "privileged"
      ? ["clear", "configure", "copy", "disable", "exit", "ping", "show", "traceroute", "write"]
      : mode === "config"
        ? ["end", "exit", "hostname", "interface", "ip", "no"]
        : ["description", "end", "exit", "ip", "no", "shutdown"];

  const showOptions = device === "Switch"
    ? ["interfaces", "mac", "running-config", "version", "vlan"]
    : ["interfaces", "ip", "running-config", "startup-config", "version"];

  const ipOptions = ["address", "interface", "route"];
  const words = input.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let options = root;

  if (words[0] === "show") options = words.length === 1 ? showOptions : words[1] === "ip" ? ["interface", "route"] : [];
  else if (words[0] === "show" && words[1] === "ip") options = ["interface", "route"];
  else if (words[0] === "ip") options = ipOptions;
  else if (words[0] === "interface") options = ["gigabitethernet0/0", "gigabitethernet0/1", "vlan1"];
  else if (words[0] === "no") options = ["shutdown", "ip"];
  else if (words[0] === "configure") options = ["terminal"];

  if (words.length === 0) options = root;
  return options.map((option) => `  ${option}`).concat(["", "  <cr>"]);
}

function runIos(
  raw: string,
  device: Device,
  mode: string,
  network: NetworkState,
  updateNetwork: (next: NetworkState) => void,
  setMode: (next: string) => void,
  setSelectedInterface: (next: string) => void,
) {
  const command = raw.trim().toLowerCase().replace(/\s+/g, " ");
  const parts = command.split(" ");
  const exact = (full: string) => abbreviate(full, command) && command.split(" ").length === full.split(" ").length;
  const next = { ...network };
  const output: string[] = [];
  let error = false;

  if (!command) return { output, error };

  if (exact("enable") && mode === "user") {
    setMode("privileged");
    return { output: [] };
  }
  if (exact("disable") && mode === "privileged") {
    setMode("user");
    return { output: [] };
  }
  if (exact("configure terminal") && mode === "privileged") {
    setMode("config");
    return { output: ["Enter configuration commands, one per line. End with CNTL/Z."] };
  }
  if (exact("end") && mode !== "user") {
    setMode("privileged");
    return { output: [] };
  }
  if (exact("exit")) {
    setMode(mode === "interface" ? "config" : mode === "config" ? "privileged" : "user");
    return { output: [] };
  }

  if (mode === "config" && parts[0] === "hostname" && parts[1]) {
    next.hostname = raw.trim().split(/\s+/).slice(1).join(" ");
    updateNetwork(next);
    return { output: [] };
  }

  if (mode === "config" && parts[0] === "interface" && parts[1]) {
    setSelectedInterface(parts.slice(1).join(""));
    setMode("interface");
    return { output: [] };
  }

  if (mode === "interface" && parts[0] === "ip" && parts[1] === "address" && parts[2] && parts[3]) {
    next.routerIp = parts[2];
    next.subnet = parts[3];
    updateNetwork(next);
    return { output: [] };
  }

  if (mode === "interface" && exact("no shutdown")) {
    next.interfaceUp = true;
    updateNetwork(next);
    return { output: ["%LINK-5-CHANGED: Interface changed state to up", "%LINEPROTO-5-UPDOWN: Line protocol changed state to up"] };
  }

  if (mode === "interface" && exact("shutdown")) {
    next.interfaceUp = false;
    updateNetwork(next);
    return { output: ["%LINK-5-CHANGED: Interface changed state to administratively down"] };
  }

  if (exact("show version") && mode !== "user") {
    output.push(
      `${network.hostname} Software, Version 15.2(4)M`,
      "Technical Support: https://www.cisco.com/",
      "Cisco IOS Software, simulated learning environment",
      "System image file is simulated",
      "This device is running a CERTPATH IOS command simulation.",
    );
  } else if (exact("show running-config") && mode !== "user") {
    output.push(
      "Building configuration...",
      "",
      `hostname ${network.hostname}`,
      "!",
      `interface GigabitEthernet0/0`,
      ` ip address ${network.routerIp} ${network.subnet}`,
      network.interfaceUp ? " no shutdown" : " shutdown",
      "!",
      `interface Vlan${network.switchVlan}`,
      "!",
      "end",
    );
  } else if (exact("show startup-config") && mode !== "user") {
    output.push("% Startup configuration is not saved.");
  } else if (exact("show ip interface brief") && mode !== "user") {
    output.push(
      "Interface              IP-Address      OK? Method Status                Protocol",
      `GigabitEthernet0/0     ${network.routerIp.padEnd(15)} YES manual ${network.interfaceUp ? "up                    up" : "administratively down down"}`,
      "GigabitEthernet0/1     unassigned      YES unset  administratively down down",
      `Vlan${network.switchVlan}                  ${device === "Switch" ? "192.168.1.2" : "unassigned"}       YES manual up                    up`,
    );
  } else if (exact("show interfaces") && mode !== "user") {
    output.push(
      "GigabitEthernet0/0 is " + (network.interfaceUp ? "up, line protocol is up" : "administratively down, line protocol is down"),
      `  Internet address is ${network.routerIp}/${network.subnet}`,
      "  Hardware is simulated Ethernet, address is 0011.2233.4455",
      "  MTU 1500 bytes, BW 1000000 Kbit/sec",
    );
  } else if (exact("show ip route") && mode !== "user") {
    output.push(
      "Codes: C - connected, S - static",
      network.interfaceUp ? `C    ${network.routerIp.replace(/\.\d+$/, ".0")}/24 is directly connected, GigabitEthernet0/0` : "No active routes.",
    );
  } else if (exact("show vlan brief") && device === "Switch" && mode !== "user") {
    output.push("VLAN Name                             Status    Ports", "---- -------------------------------- --------- -------------------------------", `${network.switchVlan}    default                          active    Gi0/1, Gi0/2`);
  } else if (exact("show mac address-table") && device === "Switch" && mode !== "user") {
    output.push("          Mac Address Table", "-------------------------------------------", "Vlan    Mac Address       Type        Ports", ` ${network.switchVlan}    0011.2233.4455    DYNAMIC     Gi0/1`);
  } else if (parts[0] === "ping" && parts[1]) {
    output.push(`Type escape sequence to abort.`, `Sending 5, 100-byte ICMP Echos to ${parts[1]}, timeout is 2 seconds:`);
    const reachable = network.interfaceUp && (parts[1] === network.routerIp || parts[1] === "192.168.1.10");
    output.push(reachable ? "!!!!!" : ".....", reachable ? "Success rate is 100 percent (5/5)" : "Success rate is 0 percent (0/5)");
  } else if (exact("write memory") || exact("copy running-config startup-config")) {
    output.push("Building configuration...", "[OK]");
  } else if (exact("traceroute") || parts[0] === "traceroute") {
    output.push("Type escape sequence to abort.", "Tracing the route (simulated)...", "  1  192.168.1.1", "  2  Destination reached (simulated).");
  } else {
    error = true;
    output.push(
      "% Invalid input detected at '^' marker.",
      "Check the command spelling, abbreviation, syntax, or current device mode.",
    );
  }

  return { output, error };
}

function runPc(raw: string, network: NetworkState) {
  const command = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (command === "ipconfig" || command === "ipconfig /all") {
    return {
      output: [
        "Windows IP Configuration",
        "",
        "Ethernet adapter Ethernet:",
        "   Connection-specific DNS Suffix  . : certpath.local",
        `   IPv4 Address. . . . . . . . . . . : ${network.pcIp}`,
        "   Subnet Mask . . . . . . . . . . . : 255.255.255.0",
        `   Default Gateway . . . . . . . . . : ${network.pcGateway}`,
        "",
        "SIMULATED PC NETWORK CONFIGURATION",
      ],
    };
  }

  const ping = command.match(/^ping\s+(.+)$/);
  if (ping) {
    const host = ping[1];
    const reachable = network.interfaceUp &&
      (host === network.routerIp || host === network.pcGateway);
    return {
      output: [
        `Pinging ${host} with 32 bytes of data:`,
        ...(reachable
          ? Array(4).fill(`Reply from ${host}: bytes=32 time<1ms TTL=255`)
          : Array(4).fill("Request timed out.")),
        "",
        `Ping statistics for ${host}:`,
        reachable
          ? "    Packets: Sent = 4, Received = 4, Lost = 0 (0% loss),"
          : "    Packets: Sent = 4, Received = 0, Lost = 4 (100% loss),",
        "",
        "SIMULATED RESULT — no real network traffic was sent.",
      ],
    };
  }

  if (command === "help") return { output: ["Available commands:", "  ipconfig", "  ipconfig /all", "  ping <host>", "  cls", "  help"] };
  if (command === "cls") return { output: ["__CLEAR__"] };
  return { output: [`'${raw.trim()}' is not recognized as an internal or external command.`], error: true };
}

export function NetworkingTerminal() {
  const [device, setDevice] = useState<Device>("Router");
  const [network, setNetwork] = useState<NetworkState>(initialNetwork);
  const [mode, setMode] = useState("user");
  const [selectedInterface, setSelectedInterface] = useState("GigabitEthernet0/0");
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<Entry[]>([]);
  const [commands, setCommands] = useState<string[]>([]);
  const [commandIndex, setCommandIndex] = useState(-1);
  const [helpLines, setHelpLines] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const prompt = getPrompt(device, mode, network);

  function switchDevice(next: Device) {
    setDevice(next);
    setMode("user");
    setInput("");
    setHistory([]);
    setHelpLines([]);
    setCommandIndex(-1);
  }

  function runCommand(value: string) {
    const trimmed = value.trim();
    if (!trimmed) return;

    if (trimmed.toLowerCase() === "clear" || trimmed.toLowerCase() === "cls") {
      setHistory([]);
      setInput("");
      setHelpLines([]);
      return;
    }

    const result = device === "PC"
      ? runPc(trimmed, network)
      : runIos(trimmed, device, mode, network, setNetwork, setMode, setSelectedInterface);

    if (result.output?.[0] === "__CLEAR__") {
      setHistory([]);
    } else {
      setHistory((previous) => [...previous, {
        command: trimmed,
        output: result.output ?? [],
        error: result.error,
      }]);
    }

    setCommands((previous) => [...previous, trimmed]);
    setCommandIndex(-1);
    setInput("");
    setHelpLines([]);

    requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      runCommand(input);
      return;
    }

    if (device !== "PC" && (event.key === "?" || (event.shiftKey && event.code === "Slash"))) {
      event.preventDefault();
      setHelpLines(iosHelp(input, mode, device));
      setInput((current) => current.endsWith(" ") || !current ? current : current + " ");
      return;
    }

    if (event.key === "Tab") {
      event.preventDefault();
      const candidates = mode === "user"
        ? ["enable", "exit", "ping", "show"]
        : iosCommands;
      const result = completeCommand(input, candidates);
      if (result.matches.length === 1) setInput(result.input);
      else if (result.matches.length > 1) setHelpLines(result.matches.map((item) => `  ${item}`));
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

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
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
          {(["PC", "Router", "Switch"] as Device[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => switchDevice(item)}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                device === item
                  ? "bg-emerald-500 text-black"
                  : "border border-white/10 text-white/65 hover:border-emerald-500/50 hover:text-white"
              }`}
            >
              {item}
            </button>
          ))}
          <span className="ml-auto self-center text-[10px] text-white/40">
            {device === "PC" ? "Windows Command Prompt" : `Cisco IOS · ${mode.toUpperCase()} MODE`}
          </span>
        </div>

        <div
          className="h-[480px] overflow-y-auto p-5 font-mono text-xs leading-6 text-emerald-100 sm:p-6 sm:text-sm"
          onClick={() => inputRef.current?.focus()}
        >
          <p className="text-emerald-400">CERTPATH Networking Lab</p>
          <p className="mb-5 text-white/50">
            {device === "PC"
              ? "Windows command prompt simulation."
              : "Cisco IOS command-line simulation. Use ? for contextual help and Tab for completion."}
          </p>

          {history.map((entry, index) => (
            <div key={`${index}-${entry.command}`} className="mb-4">
              <p className="break-all">
                <span className="text-emerald-400">{prompt}</span>{" "}
                <span className="text-white">{entry.command}</span>
              </p>
              <div className={`whitespace-pre-wrap break-words ${entry.error ? "text-amber-300" : "text-emerald-100/85"}`}>
                {entry.output.map((line, lineIndex) => (
                  <p key={lineIndex} className="min-h-5">{line || "\u00a0"}</p>
                ))}
              </div>
            </div>
          ))}

          {helpLines.length > 0 && (
            <div className="mb-3 whitespace-pre-wrap text-emerald-200">
              {helpLines.map((line, index) => <p key={index}>{line || "\u00a0"}</p>)}
            </div>
          )}

          <div className="flex items-center gap-2">
            <span className="shrink-0 text-emerald-400">{prompt}</span>
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              className="min-w-0 flex-1 border-0 bg-transparent text-white outline-none ring-0 placeholder:text-white/25 focus:ring-0"
              placeholder="Enter a command..."
              autoComplete="off"
              spellCheck={false}
              aria-label="Enter a simulated device command"
            />
            <span className="animate-pulse text-emerald-400">▋</span>
          </div>
          <div ref={bottomRef} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#111a17] px-5 py-3">
          <span className="text-[10px] text-white/40">
            Enter: execute · ↑/↓: history · Tab: complete · ?: IOS help
          </span>
          <button
            type="button"
            onClick={() => { setHistory([]); setInput(""); setHelpLines([]); }}
            className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/60 transition hover:border-emerald-500/50 hover:text-emerald-300"
          >
            Clear terminal
          </button>
        </div>
      </section>

      <aside className="space-y-5">
        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs font-semibold tracking-widest text-emerald-500">DEVICE REFERENCE</p>
          <h2 className="mt-2 text-lg font-semibold">{device} commands</h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            {device === "PC"
              ? "Try Windows networking commands."
              : "Use Cisco abbreviations, ? for help, and Tab to complete commands."}
          </p>
          <div className="mt-5 space-y-2">
            {(device === "PC"
              ? ["ipconfig", "ipconfig /all", "ping 192.168.1.1", "help"]
              : mode === "user"
                ? ["enable", "show ?", "ping 192.168.1.10"]
                : ["configure terminal", "show ip interface brief", "show running-config", "show ip route", "interface gigabitethernet0/0", "no shutdown"]
            ).map((command) => (
              <button
                key={command}
                type="button"
                onClick={() => { setInput(command); inputRef.current?.focus(); }}
                className="w-full rounded-xl border border-border bg-surface-secondary/60 p-3 text-left transition hover:border-emerald-500/50"
              >
                <code className="block break-all text-xs font-semibold text-emerald-600 dark:text-emerald-300">{command}</code>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs font-semibold tracking-widest text-emerald-500">LAB NETWORK STATE</p>
          <div className="mt-3 space-y-2 text-xs text-muted">
            <p>Router IP: <code>{network.routerIp}</code></p>
            <p>Router interface: <code>{network.interfaceUp ? "up/up" : "administratively down"}</code></p>
            <p>PC IP: <code>{network.pcIp}</code></p>
            <p>PC gateway: <code>{network.pcGateway}</code></p>
            <p>Switch VLAN: <code>{network.switchVlan}</code></p>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4">
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">SIMULATION NOTICE</p>
          <p className="mt-2 text-xs leading-5 text-muted">
            Commands and connectivity are simulated inside this lab. No real network traffic or device configuration is performed.
          </p>
        </div>
      </aside>
    </div>
  );
}
