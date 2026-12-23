"use client";

import { useState } from "react";
import type { NocShift } from "@/lib/noc/engine";
import { MONO } from "../noc-parts";

/** The team password manager: the logins the student has been given for the rotation. */
export function Vault({ shift }: { shift: NocShift }) {
  const [shown, setShown] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied((current) => (current === key ? null : current)), 1500);
    } catch {
      setShown((current) => [...current, key]);
    }
  };
  return (
    <div className="h-full overflow-y-auto bg-[#151a1a] p-4 text-white">
      <p className="text-sm font-semibold">Team Vault · Network operations</p>
      <p className="mt-0.5 text-xs text-white/45">Shared with you by Renee Alleyne for the NOC rotation.</p>
      <ul className="mt-4 space-y-2.5">
        {shift.scenario.vault.map((item) => {
          const visible = shown.includes(item.name);
          return (
            <li key={item.name} data-guide={item.name.startsWith("Network devices") ? "vault-net" : undefined} className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs">
              <p className="font-semibold text-white">{item.name}</p>
              <p className="mt-0.5 text-white/45">{item.url}</p>
              <div className="mt-2 grid gap-1.5 sm:grid-cols-[5.5rem_1fr]">
                <span className="text-white/45">Username</span>
                <span className="flex items-center gap-2">
                  <span style={MONO}>{item.user}</span>
                  <button type="button" onClick={() => copy(`${item.name}:user`, item.user)} className="rounded border border-white/15 px-1.5 text-[0.625rem] text-white/70 hover:border-teal-400">
                    {copied === `${item.name}:user` ? "Copied" : "Copy"}
                  </button>
                </span>
                <span className="text-white/45">Password</span>
                <span className="flex items-center gap-2">
                  <span style={MONO} className="select-text">
                    {visible ? item.secret : "••••••••••"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShown((current) => (visible ? current.filter((name) => name !== item.name) : [...current, item.name]))}
                    className="rounded border border-white/15 px-1.5 text-[0.625rem] text-white/70 hover:border-teal-400"
                  >
                    {visible ? "Hide" : "Show"}
                  </button>
                  <button type="button" onClick={() => copy(item.name, item.secret)} className="rounded border border-white/15 px-1.5 text-[0.625rem] text-white/70 hover:border-teal-400">
                    {copied === item.name ? "Copied" : "Copy"}
                  </button>
                </span>
              </div>
              <p className="mt-2 leading-5 text-white/55">{item.note}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
