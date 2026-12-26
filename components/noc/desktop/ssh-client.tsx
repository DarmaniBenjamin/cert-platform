"use client";

import { useEffect, useRef, useState } from "react";
import { ownerOf } from "@/lib/netsim/net";
import type { NocShift } from "@/lib/noc/engine";
import { LabConsole } from "@/components/labs/lab-console";
import { MONO } from "../noc-parts";
import { LinkView } from "./link-view";

export type SshSession = {
  key: number;
  device: string;
  via: "ssh" | "oob";
  /** The address it connected to. */
  address: string;
  /** Logging in: asking for the username, then the password; then the device's CLI. */
  stage: "user" | "password" | "open" | "closed";
  user: string;
  tries: number;
  log: string[];
};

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
  stacked,
}: {
  shift: NocShift;
  sessions: SshSession[];
  setSessions: (sessions: SshSession[]) => void;
  active: number | null;
  setActive: (key: number | null) => void;
  onChange: () => void;
  /** Recording mode: the live link view sits above the terminal, both in the middle column. */
  stacked?: boolean;
}) {
  const { scenario, lab } = shift;
  const watching = !!scenario.linkWatch?.show(shift);
  const [host, setHost] = useState("");
  const [error, setError] = useState<string | null>(null);
  // The saved-sessions list folds away once you're connected on a smaller screen, so the
  // terminal (and the live link view) get the room. The Sessions button brings it back.
  const [list, setList] = useState(true);
  const managed = Object.keys(scenario.management);

  function open(device: string, via: "ssh" | "oob", address = scenario.management[device], user = "") {
    setError(null);
    if (via === "ssh" && !shift.reaches(scenario.workstation, address)) {
      setError(`Network error: Connection timed out (${address}, port 22). The workstation can't reach this device. If it's cut off, try its out-of-band console session.`);
      return;
    }
    const key = Math.max(0, ...sessions.map((item) => item.key)) + 1;
    const port = scenario.oob.indexOf(device) + 1;
    const log =
      via === "ssh"
        ? [`Connecting to ${address} port 22...`, `Authorized access only. ${scenario.company} network.`, ""]
        : [`Connecting to ${scenario.oobServer.address} (console server OOB-CS1) over 4G...`, `Port ${port}: ${lab.displayName(device)} console`, ""];
    setSessions([...sessions, { key, device, via, address: via === "ssh" ? address : scenario.oobServer.address, stage: user ? "password" : "user", user, tries: 0, log }]);
    setActive(key);
    if (window.innerWidth < 1700) setList(false);
  }

  /** The login prompts: username, then password, checked against the device (or console server) accounts. */
  function answer(session: SshSession, value: string) {
    const account = session.via === "ssh" ? scenario.login : scenario.oobServer;
    const update = (patch: Partial<SshSession>) => setSessions(sessions.map((item) => (item.key === session.key ? { ...item, ...patch } : item)));
    if (session.stage === "user") {
      update({ stage: "password", user: value.trim(), log: [...session.log, `login as: ${value.trim()}`] });
      return;
    }
    if (session.user === account.user && value === account.password) {
      const intro =
        session.via === "ssh"
          ? ["", `${session.user}@${session.address}'s password:`, ""]
          : ["", `${session.user}@OOB-CS1's password:`, `Connected to port ${scenario.oob.indexOf(session.device) + 1}. Press Enter to get the router's console.`, ""];
      // The session starts on a fresh screen: the login above, then the device.
      lab.clearScreen(session.device);
      shift.mark(`${session.via}:${session.device}`);
      lab.print(session.device, [...session.log, ...intro]);
      update({ stage: "open" });
      onChange();
      return;
    }
    const tries = session.tries + 1;
    update({
      stage: tries >= 3 ? "closed" : "user",
      tries,
      user: "",
      log: [...session.log, `${session.user}@${session.via === "ssh" ? session.address : "OOB-CS1"}'s password:`, "Access denied", ...(tries >= 3 ? ["Server refused our login after 3 attempts. Session closed."] : [""])],
    });
  }

  function quick() {
    // "ssh noc@10.1.10.1", "noc@10.1.10.1" or just "10.1.10.1".
    const typed = host.trim().replace(/^ssh\s+/i, "");
    const [user, target] = typed.includes("@") ? [typed.split("@")[0], typed.split("@").slice(1).join("@")] : ["", typed];
    // Any of a device's addresses works, like the real thing (a router's WAN address, say).
    const owner = /^\d+\.\d+\.\d+\.\d+$/.test(target) ? ownerOf(lab, target)?.dev.id : undefined;
    const device = managed.find((id) => scenario.management[id] === target || id === owner || lab.displayName(id).toLowerCase() === target.toLowerCase());
    if (!device) {
      setError(`Network error: Connection timed out (${target || "no host"}). No managed device answers at that address.`);
      return;
    }
    open(device, "ssh", /^\d+\.\d+\.\d+\.\d+$/.test(target) ? target : scenario.management[device], typed.includes("@") ? user : "");
  }

  const current = sessions.find((item) => item.key === active) ?? null;

  return (
    <div className="flex h-full bg-[#1e1e1e] text-white">
      <aside className={`flex w-56 shrink-0 flex-col border-r border-white/10 bg-[#252526] max-md:hidden ${stacked || !list ? "hidden" : ""}`}>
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
            <button key={id} type="button" data-guide={`ssh-${id}`} onClick={() => open(id, "ssh")} className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs hover:bg-white/10">
              <span>{lab.displayName(id)}</span>
              <span style={MONO} className="text-[0.625rem] text-white/40">
                {scenario.management[id]}
              </span>
            </button>
          ))}
          <p className="px-1 pb-1 pt-3 text-[0.625rem] font-semibold uppercase tracking-wider text-white/50">Out-of-band console</p>
          {scenario.oob.map((id, index) => (
            <button key={id} type="button" data-guide={`oob-${id}`} onClick={() => open(id, "oob")} className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs hover:bg-white/10">
              <span>{lab.displayName(id)}</span>
              <span style={MONO} className="text-[0.625rem] text-white/40">
                OOB-CS1:{index + 1}
              </span>
            </button>
          ))}
          <p className="px-2 pt-3 text-[0.625rem] leading-4 text-white/35">
            The console server reaches each router&apos;s console port over 4G, even when its network link is down. It has its own login (see the Vault).
          </p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center gap-1 overflow-x-auto bg-[#2d2d2d] px-1.5 pt-1">
          {!stacked && (
            <button
              type="button"
              onClick={() => setList(!list)}
              aria-pressed={list}
              data-guide="ssh-sessions"
              className="mb-1 rounded px-2 py-1 text-[0.6875rem] text-white/60 hover:bg-white/10 hover:text-white max-md:hidden"
            >
              {list ? "◂ Hide sessions" : "▸ Sessions"}
            </button>
          )}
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
            className={`ml-auto rounded bg-[#3c3c3c] px-2 py-1 text-xs text-white ${stacked ? "" : "md:hidden"}`}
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
        <div className={`flex min-h-0 flex-1 ${stacked ? "flex-col" : ""}`}>
          {watching && stacked && <LinkView shift={shift} stacked />}
          <div data-guide="terminal-pane" className="min-h-0 min-w-0 flex-1">
          {current && current.stage !== "open" ? (
            <LoginPrompt session={current} onAnswer={(value) => answer(current, value)} />
          ) : current ? (
            <LabConsole key={current.key} lab={lab} device={current.device} tabs={[current.device]} bare started onStart={() => undefined} onReset={() => undefined} onChange={onChange} screenHeight="h-full" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-white/50">
              <p>No open sessions.</p>
              <p className="text-xs">Pick a saved session on the left, or type an address in Quick connect.</p>
            </div>
          )}
          </div>
          {watching && !stacked && (
            <div className="w-44 shrink-0 max-sm:hidden">
              <LinkView shift={shift} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** A session that is still logging in: "login as:" then a password prompt that echoes nothing. */
function LoginPrompt({ session, onAnswer }: { session: SshSession; onAnswer: (value: string) => void }) {
  const [value, setValue] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), [session.stage, session.tries]);
  const prompt = session.stage === "user" ? "login as: " : `${session.user}@${session.via === "ssh" ? session.address : "OOB-CS1"}'s password: `;
  return (
    <div style={MONO} className="h-full cursor-text select-text overflow-y-auto bg-[#0c0c0c] p-5 text-[0.8125rem] leading-5 text-emerald-100/90" onClick={() => input.current?.focus()}>
      {session.log.map((line, index) => (
        <div key={index} className="min-h-5 whitespace-pre-wrap">
          {line}
        </div>
      ))}
      {session.stage === "closed" ? null : (
        <form
          className="flex"
          onSubmit={(event) => {
            event.preventDefault();
            onAnswer(value);
            setValue("");
          }}
        >
          <span className="whitespace-pre text-emerald-300">{prompt}</span>
          <input
            ref={input}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            type={session.stage === "password" ? "password" : "text"}
            autoComplete="off"
            spellCheck={false}
            aria-label={session.stage === "user" ? "Username" : "Password"}
            className={`min-w-0 flex-1 bg-transparent text-emerald-100 outline-none ${session.stage === "password" ? "text-transparent caret-emerald-300" : ""}`}
          />
        </form>
      )}
    </div>
  );
}
