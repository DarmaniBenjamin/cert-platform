"use client";

import { useState } from "react";
import type { NocShift } from "@/lib/noc/engine";
import { LabConsole } from "@/components/labs/lab-console";
import { MONO } from "../noc-parts";

export type SshSession = { key: number; device: string; via: "ssh" | "oob" };

/**
 * An SSH client: saved sessions on the left, open sessions as tabs. SSH only connects to what
 * the workstation can actually reach; the out-of-band sessions go through the console server,
 * which is how a NOC still gets onto a router whose network link is down.
 */
export function SshClient({
  shift,
  sessions,
  setSessions,
  active,
  setActive,
  onChange,
}: {
  shift: NocShift;
  sessions: SshSession[];
  setSessions: (sessions: SshSession[]) => void;
  active: number | null;
  setActive: (key: number | null) => void;
  onChange: () => void;
}) {
  const { scenario, lab } = shift;
  const [host, setHost] = useState("");
  const [error, setError] = useState<string | null>(null);
  const managed = Object.keys(scenario.management);

  function open(device: string, via: "ssh" | "oob", address = scenario.management[device], user = scenario.login.user) {
    setError(null);
    if (via === "ssh" && !shift.reaches(scenario.workstation, address)) {
      setError(`Network error: Connection timed out (${address}, port 22). The workstation can't reach this device. If it's cut off, try its out-of-band console session.`);
      return;
    }
    if (via === "ssh" && user !== scenario.login.user) {
      setError(`${user}@${address}: Access denied. Only the NOC account (${scenario.login.user}) can log in to the network devices.`);
      return;
    }
    // What the session shows when it opens, like a real SSH client.
    lab.print(
      device,
      via === "ssh"
        ? [`login as: ${user}`, `Keyboard-interactive authentication prompts from server:`, `| Password: ********`, `End of keyboard-interactive prompts from server`, `Authorized access only. ${scenario.company} network.`, ""]
        : [`Connected to OOB-CS1 port ${scenario.oob.indexOf(device) + 1} (${lab.displayName(device)} console) over 4G.`, ""]
    );
    const key = Math.max(0, ...sessions.map((item) => item.key)) + 1;
    setSessions([...sessions, { key, device, via }]);
    setActive(key);
  }

  function quick() {
    // "ssh noc@10.1.10.1", "noc@10.1.10.1" or just "10.1.10.1".
    const typed = host.trim().replace(/^ssh\s+/i, "");
    const [user, target] = typed.includes("@") ? [typed.split("@")[0], typed.split("@").slice(1).join("@")] : [scenario.login.user, typed];
    const device = managed.find((id) => scenario.management[id] === target || lab.displayName(id).toLowerCase() === target.toLowerCase());
    if (!device) {
      setError(`Network error: Connection timed out (${target || "no host"}). No managed device answers at that address.`);
      return;
    }
    open(device, "ssh", /^\d+\.\d+\.\d+\.\d+$/.test(target) ? target : scenario.management[device], user);
  }

  const current = sessions.find((item) => item.key === active) ?? null;

  return (
    <div className="flex h-full bg-[#1e1e1e] text-white">
      <aside className="flex w-56 shrink-0 flex-col border-r border-white/10 bg-[#252526] max-md:hidden">
        <form
          className="space-y-1.5 border-b border-white/10 p-3"
          onSubmit={(event) => {
            event.preventDefault();
            quick();
          }}
        >
          <p className="text-[0.625rem] font-semibold uppercase tracking-wider text-white/50">Quick connect: user@host</p>
          <input
            value={host}
            onChange={(event) => setHost(event.target.value)}
            placeholder={`${scenario.login.user}@10.0.10.1`}
            spellCheck={false}
            style={MONO}
            className="w-full rounded border border-white/15 bg-black/40 px-2 py-1 text-xs outline-none focus:border-sky-500"
          />
        </form>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          <p className="px-1 pb-1 pt-1 text-[0.625rem] font-semibold uppercase tracking-wider text-white/50">Saved sessions · SSH</p>
          {managed.map((id) => (
            <button key={id} type="button" onDoubleClick={() => open(id, "ssh")} onClick={() => open(id, "ssh")} className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs hover:bg-white/10">
              <span>{lab.displayName(id)}</span>
              <span style={MONO} className="text-[0.625rem] text-white/40">
                {scenario.management[id]}
              </span>
            </button>
          ))}
          <p className="px-1 pb-1 pt-3 text-[0.625rem] font-semibold uppercase tracking-wider text-white/50">Out-of-band console</p>
          {scenario.oob.map((id, index) => (
            <button key={id} type="button" onClick={() => open(id, "oob")} className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs hover:bg-white/10">
              <span>{lab.displayName(id)}</span>
              <span style={MONO} className="text-[0.625rem] text-white/40">
                OOB-CS1:{index + 1}
              </span>
            </button>
          ))}
          <p className="px-2 pt-3 text-[0.625rem] leading-4 text-white/35">The console server reaches each router&apos;s console port over 4G, even when its network link is down.</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center gap-1 overflow-x-auto bg-[#2d2d2d] px-1.5 pt-1">
          {sessions.map((item) => (
            <div key={item.key} className={`flex items-center gap-2 rounded-t px-3 py-1.5 text-xs ${item.key === active ? "bg-[#0c0c0c] text-white" : "text-white/55 hover:bg-white/5"}`}>
              <button type="button" onClick={() => setActive(item.key)}>
                {item.via === "oob" ? "⚡ " : ""}
                {lab.displayName(item.device)}
              </button>
              <button
                type="button"
                aria-label="Close session"
                onClick={() => {
                  const rest = sessions.filter((other) => other.key !== item.key);
                  setSessions(rest);
                  if (active === item.key) setActive(rest[rest.length - 1]?.key ?? null);
                }}
                className="text-white/40 hover:text-white"
              >
                ×
              </button>
            </div>
          ))}
          {/* Phones: the saved sessions list is hidden, so offer them here. */}
          <select
            value=""
            onChange={(event) => {
              const [via, id] = event.target.value.split(":");
              if (id) open(id, via as "ssh" | "oob");
            }}
            className="ml-auto rounded bg-[#3c3c3c] px-2 py-1 text-xs text-white md:hidden"
          >
            <option value="">+ Session</option>
            {managed.map((id) => (
              <option key={id} value={`ssh:${id}`}>
                SSH {lab.displayName(id)}
              </option>
            ))}
            {scenario.oob.map((id) => (
              <option key={id} value={`oob:${id}`}>
                Console {lab.displayName(id)}
              </option>
            ))}
          </select>
        </div>
        {error && <p className="shrink-0 bg-red-600/20 px-3 py-2 text-xs leading-5 text-red-100">{error}</p>}
        <div className="min-h-0 flex-1">
          {current ? (
            <LabConsole key={current.key} lab={lab} device={current.device} tabs={[current.device]} bare started onStart={() => undefined} onReset={() => undefined} onChange={onChange} screenHeight="h-full" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-white/50">
              <p>No open sessions.</p>
              <p className="text-xs">Pick a saved session on the left, or type an address in Quick connect.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
