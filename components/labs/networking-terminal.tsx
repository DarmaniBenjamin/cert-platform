"use client";

import { useRef, useState, type KeyboardEvent } from "react";

type HistoryEntry = {
  command: string;
  output: string[];
  error?: boolean;
};

const examples = [
  { command: "ipconfig", description: "Display network configuration" },
  { command: "ping 8.8.8.8", description: "Test connectivity to a host" },
  { command: "tracert google.com", description: "Trace the route to a host" },
  { command: "show ip interface brief", description: "View Cisco interface status" },
];

function simulateCommand(raw: string): { output: string[]; error?: boolean } {
  const command = raw.trim().toLowerCase().replace(/\s+/g, " ");

  if (!command) return { output: [] };

  if (command === "help") {
    return {
      output: [
        "Available commands:",
        "  ipconfig                     Display IP configuration",
        "  ping <host>                  Test network connectivity",
        "  tracert <host>               Trace the route to a destination",
        "  show ip interface brief      Cisco interface summary",
        "  clear                        Clear the terminal",
        "  help                         Show this help message",
        "",
        "Examples: ping 8.8.8.8 | tracert google.com",
      ],
    };
  }

  if (command === "ipconfig" || command === "ipconfig /all") {
    return {
      output: [
        "Windows IP Configuration",
        "",
        "Ethernet adapter Ethernet:",
        "   Connection-specific DNS Suffix  . : certpath.local",
        "   IPv4 Address. . . . . . . . . . . : 192.168.1.105",
        "   Subnet Mask . . . . . . . . . . . : 255.255.255.0",
        "   Default Gateway . . . . . . . . . : 192.168.1.1",
        "",
        "Wireless LAN adapter Wi-Fi:",
        "   Media State . . . . . . . . . . . : Media disconnected",
      ],
    };
  }

  const pingMatch = command.match(/^ping\s+(.+)$/);
  if (pingMatch) {
    const host = pingMatch[1];
    if (host.startsWith("-") || host.length > 253) {
      return { output: ["Invalid host name or address."], error: true };
    }

    return {
      output: [
        `Pinging ${host} with 32 bytes of data:`,
        `Reply from ${host}: bytes=32 time=24ms TTL=117`,
        `Reply from ${host}: bytes=32 time=21ms TTL=117`,
        `Reply from ${host}: bytes=32 time=26ms TTL=117`,
        `Reply from ${host}: bytes=32 time=22ms TTL=117`,
        "",
        `Ping statistics for ${host}:`,
        "    Packets: Sent = 4, Received = 4, Lost = 0 (0% loss),",
        "Approximate round trip times in milli-seconds:",
        "    Minimum = 21ms, Maximum = 26ms, Average = 23ms",
        "",
        "SIMULATED RESULT — no real network traffic was sent.",
      ],
    };
  }

  const traceMatch = command.match(/^tracert\s+(.+)$/);
  if (traceMatch) {
    const host = traceMatch[1];
    if (host.startsWith("-") || host.length > 253) {
      return { output: ["Invalid host name or address."], error: true };
    }

    return {
      output: [
        `Tracing route to ${host} over a maximum of 30 hops:`,
        "",
        "  1     1 ms     1 ms     2 ms  192.168.1.1",
        "  2     8 ms     9 ms     8 ms  10.20.0.1",
        "  3    14 ms    13 ms    15 ms  172.16.5.1",
        `  4    22 ms    21 ms    23 ms  ${host}`,
        "",
        "Trace complete.",
        "",
        "SIMULATED RESULT — no real network route was traced.",
      ],
    };
  }

  if (command === "show ip interface brief") {
    return {
      output: [
        "Interface              IP-Address      OK? Method Status                Protocol",
        "GigabitEthernet0/0     192.168.1.1     YES manual up                    up",
        "GigabitEthernet0/1     unassigned      YES unset  administratively down down",
        "Serial0/0/0            10.0.0.1        YES manual up                    up",
        "Vlan1                  192.168.1.10    YES manual up                    up",
      ],
    };
  }

  if (command === "clear") return { output: ["__CLEAR__"] };

  return {
    output: [
      `'${raw.trim()}' is not recognized as a supported command.`,
      "Type 'help' to see the available commands.",
    ],
    error: true,
  };
}

export function NetworkingTerminal() {
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [commandIndex, setCommandIndex] = useState(-1);
  const [commands, setCommands] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  function runCommand(value: string) {
    const trimmed = value.trim();
    if (!trimmed) return;

    if (trimmed.toLowerCase() === "clear") {
      setHistory([]);
      setInput("");
      setCommandIndex(-1);
      return;
    }

    const result = simulateCommand(trimmed);

    setHistory((previous) => [
      ...previous,
      { command: trimmed, output: result.output, error: result.error },
    ]);
    setCommands((previous) => [...previous, trimmed]);
    setCommandIndex(-1);
    setInput("");

    requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      runCommand(input);
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (commands.length === 0) return;
      const next = commandIndex < 0
        ? commands.length - 1
        : Math.max(0, commandIndex - 1);
      setCommandIndex(next);
      setInput(commands[next]);
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (commandIndex < 0) return;
      const next = commandIndex + 1;
      if (next >= commands.length) {
        setCommandIndex(-1);
        setInput("");
      } else {
        setCommandIndex(next);
        setInput(commands[next]);
      }
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
      <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-[#0b1110] shadow-xl">
        <div className="flex items-center justify-between border-b border-white/10 bg-[#111a17] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </div>
            <span className="text-xs font-medium text-white/70">CERTPATH NETWORK TERMINAL</span>
          </div>
          <span className="text-[10px] tracking-wider text-emerald-400">SIMULATOR ONLINE</span>
        </div>

        <div
          className="h-[440px] overflow-y-auto p-5 font-mono text-xs leading-6 text-emerald-100 sm:p-6 sm:text-sm"
          onClick={() => inputRef.current?.focus()}
        >
          <p className="text-emerald-400">CERTPATH Networking Lab [Version 1.0]</p>
          <p className="text-white/50">Browser-based command practice environment.</p>
          <p className="mb-5 text-white/50">Type <span className="text-emerald-300">help</span> to view available commands.</p>

          {history.map((entry, index) => (
            <div key={`${index}-${entry.command}`} className="mb-4">
              <p className="break-all">
                <span className="text-emerald-400">student@certpath:~$</span>{" "}
                <span className="text-white">{entry.command}</span>
              </p>
              <div className={`whitespace-pre-wrap break-words ${entry.error ? "text-amber-300" : "text-emerald-100/85"}`}>
                {entry.output.map((line, lineIndex) => (
                  <p key={lineIndex} className="min-h-5">{line || "\u00a0"}</p>
                ))}
              </div>
            </div>
          ))}

          <div className="flex items-center gap-2">
            <span className="shrink-0 text-emerald-400">student@certpath:~$</span>
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              className="min-w-0 flex-1 border-0 bg-transparent text-white outline-none ring-0 placeholder:text-white/25 focus:ring-0"
              placeholder="Enter a command..."
              autoComplete="off"
              spellCheck={false}
              aria-label="Enter a simulated networking command"
            />
            <span className="animate-pulse text-emerald-400">▋</span>
          </div>
          <div ref={bottomRef} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#111a17] px-5 py-3">
          <span className="text-[10px] text-white/40">↑ / ↓ command history · Enter to execute</span>
          <button
            type="button"
            onClick={() => {
              setHistory([]);
              setInput("");
            }}
            className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/60 transition hover:border-emerald-500/50 hover:text-emerald-300"
          >
            Clear terminal
          </button>
        </div>
      </section>

      <aside className="space-y-5">
        <div className="rounded-2xl border border-border bg-surface p-5">
          <p className="text-xs font-semibold tracking-widest text-emerald-500">COMMAND REFERENCE</p>
          <h2 className="mt-2 text-lg font-semibold">Try a command</h2>
          <p className="mt-1 text-xs leading-5 text-muted">Select an example to load it into the terminal.</p>
          <div className="mt-5 space-y-2">
            {examples.map((example) => (
              <button
                key={example.command}
                type="button"
                onClick={() => {
                  setInput(example.command);
                  inputRef.current?.focus();
                }}
                className="w-full rounded-xl border border-border bg-surface-secondary/60 p-3 text-left transition hover:border-emerald-500/50"
              >
                <code className="block break-all text-xs font-semibold text-emerald-600 dark:text-emerald-300">{example.command}</code>
                <span className="mt-1 block text-[11px] text-muted">{example.description}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5">
          <p className="text-xs font-semibold tracking-widest text-emerald-600 dark:text-emerald-300">LEARNING TIP</p>
          <p className="mt-2 text-sm font-semibold">Understand what the output means.</p>
          <p className="mt-2 text-xs leading-6 text-muted">
            A successful ping indicates a response from the destination. In Cisco output, an interface showing <code>up / up</code> has both its physical and line protocol status active.
          </p>
        </div>

        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4">
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">SIMULATION NOTICE</p>
          <p className="mt-2 text-xs leading-5 text-muted">
            Outputs are preconfigured learning examples. This lab does not access your device, network, or the internet.
          </p>
        </div>
      </aside>
    </div>
  );
}
