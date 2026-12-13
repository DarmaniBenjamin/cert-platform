"use client";

import { useMemo } from "react";
import { Lab } from "@/lib/netsim/lab";
import { findLab, type LabSpec } from "@/lib/netsim/labs";
import { findAutomationLab } from "@/lib/netsim/automation-labs";
import { TopologyDiagram } from "@/components/labs/topology-diagram";
import { GlossaryText } from "@/components/ui/glossary-term";

/**
 * A remote lab's instructions: the scenario, the topology and the tasks with their commands
 * (and, for automation labs, a ready-made script filled in with the student's own server,
 * ports and password). Shown when a lab is picked and while it runs.
 */

const MONO = { fontFamily: "var(--font-code), ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" };

export type LabLogin = { host: string; password: string; devices: { device: string; sshPort: number; httpsPort: number }[] };

export const findRemoteSpec = (labId: string): LabSpec | undefined => findAutomationLab(labId) ?? findLab(labId);

/** Fills {{host}}, {{password}}, {{ssh:<id>}} and {{https:<id>}} in a task script. */
function fill(code: string, login: LabLogin | null) {
  return code.replace(/\{\{(host|password|ssh|https)(?::([\w-]+))?\}\}/g, (_, key: string, id?: string) => {
    if (key === "host") return login?.host ?? "SERVER";
    if (key === "password") return login?.password ?? "YOUR_PASSWORD";
    const device = login?.devices.find((item) => item.device === id);
    if (!device) return key === "ssh" ? "SSH_PORT" : "HTTPS_PORT";
    return String(key === "ssh" ? device.sshPort : device.httpsPort);
  });
}

function Commands({ lines }: { lines: [string, string][] }) {
  return (
    <div style={MONO} className="mt-1.5 rounded-lg bg-[#0b1110] px-3 py-2.5 text-[0.6875rem] leading-5">
      {lines.map(([prompt, command], line) =>
        prompt ? (
          <div key={line} className="flex gap-1.5">
            <span className="shrink-0 text-emerald-400/70">{prompt}</span>
            <span className="min-w-0 break-words text-white">{command}</span>
          </div>
        ) : (
          <div key={line} className="italic text-white/40">
            {command}
          </div>
        )
      )}
    </div>
  );
}

function Script({ code }: { code: string }) {
  return (
    <div className="mt-1.5 overflow-hidden rounded-lg bg-[#0b1110]">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-1">
        <span className="text-[0.625rem] font-medium text-emerald-100/60">Python</span>
        <button
          type="button"
          onClick={() => void navigator.clipboard?.writeText(code)}
          className="rounded-md border border-white/20 px-2 py-0.5 text-[0.625rem] font-medium text-emerald-100/80 transition hover:border-emerald-500 hover:text-white"
        >
          Copy
        </button>
      </div>
      <pre style={MONO} className="overflow-x-auto px-3 py-2.5 text-[0.6875rem] leading-5 text-emerald-50">
        {code}
      </pre>
    </div>
  );
}

export function RemoteLabBrief({ labId, done, login, compact = false }: { labId: string; done?: boolean[]; login?: LabLogin | null; compact?: boolean }) {
  const spec = findRemoteSpec(labId);
  const lab = useMemo(() => (spec ? new Lab(spec) : null), [spec]);
  if (!spec || !lab) return null;

  const automation = !!findAutomationLab(labId);
  const doneCount = done?.filter(Boolean).length ?? 0;
  const hasPcs = spec.devices.some((device) => device.model === "pc");
  // The in-browser lessons use a fixed password; a remote lab gets its own.
  const scenario = spec.scenario.replace(/ with the password Passpath123!/, " with the password shown on this page");

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap gap-2 text-[0.625rem] font-semibold tracking-widest">
          <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-emerald-600 dark:text-emerald-300">{automation ? "AUTOMATION" : spec.level}</span>
          <span className="rounded-md border border-border px-2.5 py-1 text-muted">{spec.difficulty.toUpperCase()}</span>
          {spec.minutes > 0 && <span className="rounded-md border border-border px-2.5 py-1 text-muted">~{spec.minutes} MIN</span>}
          <span className="rounded-md border border-border px-2.5 py-1 text-muted">{spec.tasks.length} TASKS</span>
        </div>
        <p className="mt-3 text-sm leading-6 text-muted">
          <GlossaryText text={scenario} />
        </p>
      </div>

      <div className={compact ? "grid gap-5 md:grid-cols-2" : "space-y-5"}>
        <div>
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Tasks</h3>
            {done && (
              <span className="text-xs text-muted">
                {doneCount}/{spec.tasks.length} complete
              </span>
            )}
          </div>
          {done && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-foreground/10">
              <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${spec.tasks.length ? (doneCount / spec.tasks.length) * 100 : 0}%` }} />
            </div>
          )}
          <ol className="mt-4 space-y-4">
            {spec.tasks.map((task, index) => {
              const finished = !!done?.[index];
              return (
                <li key={task.title} className="flex gap-3">
                  <span
                    className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-semibold ${finished ? "bg-emerald-500 text-black" : "border border-border text-muted"}`}
                    aria-label={finished ? "Complete" : "Not complete"}
                  >
                    {finished ? "✓" : index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-semibold ${finished ? "text-emerald-600 dark:text-emerald-300" : ""}`}>
                      <GlossaryText text={task.title} />
                    </p>
                    <p className="mt-1 text-xs leading-5 text-muted">
                      <GlossaryText text={task.detail} />
                    </p>
                    {!compact && task.script && (
                      <details className="mt-1.5 text-xs text-muted">
                        <summary className="cursor-pointer select-none text-emerald-600 dark:text-emerald-300">Show a script</summary>
                        <Script code={fill(task.script.code, login ?? null)} />
                      </details>
                    )}
                    {!compact && task.hint && (
                      <details className="mt-1.5 text-xs text-muted">
                        <summary className="cursor-pointer select-none text-emerald-600 dark:text-emerald-300">{automation ? "Show the IOS commands" : "Show commands"}</summary>
                        <Commands lines={task.hint} />
                      </details>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          {!compact && (
            <p className="mt-4 text-xs leading-5 text-muted">
              Tasks tick off by themselves as you configure the devices.
              {hasPcs && " The PCs are part of the simulation and can't be logged into; tests from them run automatically, and you can ping their addresses from the switches and routers."}
            </p>
          )}
        </div>

        <div>
          <h3 className="font-semibold">Topology</h3>
          <TopologyDiagram lab={lab} live={false} className="mt-3 rounded-xl border border-border bg-background p-2" />
          <div style={MONO} className="mt-3 space-y-1 text-[0.6875rem] leading-5 text-muted">
            {lab.cabling().map((cable, index) => (
              <p key={index}>
                <span className="text-foreground">{cable.a}</span> {cable.aIf} ── {cable.bIf} <span className="text-foreground">{cable.b}</span>
              </p>
            ))}
          </div>
          {hasPcs && (
            <div className="mt-3 space-y-0.5 border-t border-border pt-3 text-xs text-muted">
              {spec.devices.map((device) =>
                device.model === "pc" ? (
                  <p key={device.id}>
                    {device.label}: <code>{device.ip || (device.dhcp ? "DHCP" : "no IP")}</code>
                    {device.gateway ? (
                      <>
                        {" "}
                        gw <code>{device.gateway}</code>
                      </>
                    ) : null}
                  </p>
                ) : null
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
