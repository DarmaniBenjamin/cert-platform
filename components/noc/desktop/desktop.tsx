"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { NocShift } from "@/lib/noc/engine";
import { LabConsole } from "@/components/labs/lab-console";
import { playSound } from "@/components/ui/sounds";
import { MONO } from "../noc-parts";
import { WindowFrame, type WindowState } from "./window-frame";
import { Browser, type BrowserTab } from "./browser";
import { SshClient, type SshSession } from "./ssh-client";
import { CodeEditor, type CodeFile } from "./code-editor";
import { Vault } from "./vault";
import { GuidePanel } from "./guide";
import { BellIcon, BrowserIcon, CodeIcon, MailIcon, SshIcon, StartIcon, TerminalIcon, VaultIcon } from "./icons";

type AppId = "browser" | "terminal" | "ssh" | "code" | "vault";

const APPS: Record<AppId, { title: string; icon: (size?: string) => ReactNode; w: number; h: number }> = {
  browser: { title: "Browser", icon: (size) => <BrowserIcon className={size} />, w: 980, h: 620 },
  terminal: { title: "Terminal", icon: (size) => <TerminalIcon className={size} />, w: 720, h: 440 },
  ssh: { title: "SSH Client", icon: (size) => <SshIcon className={size} />, w: 900, h: 560 },
  code: { title: "Code", icon: (size) => <CodeIcon className={size} />, w: 900, h: 600 },
  vault: { title: "Vault", icon: (size) => <VaultIcon className={size} />, w: 520, h: 560 },
};

type Toast = { id: number; title: string; body: string; open: () => void };

function useCompact() {
  return useSyncExternalStore(
    (notify) => {
      window.addEventListener("resize", notify);
      return () => window.removeEventListener("resize", notify);
    },
    () => window.innerWidth < 1024,
    () => false
  );
}

/** The NOC workstation: a desktop with a taskbar, windows, notifications and the shift clock. */
export function Desktop({ shift, paused, setPaused }: { shift: NocShift; paused: boolean; setPaused: (value: boolean) => void }) {
  const { scenario, state } = shift;
  const compact = useCompact();
  const domain = scenario.domain;
  const [windows, setWindows] = useState<Record<string, WindowState>>(() => ({
    browser: { id: "browser", title: "Browser", x: 120, y: 36, w: scenario.guide ? 880 : APPS.browser.w, h: APPS.browser.h, z: 2, minimized: false, maximized: false },
  }));
  const [focus, setFocus] = useState<string>("browser");
  const [z, setZ] = useState(3);
  const [start, setStart] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [tabs, setTabs] = useState<BrowserTab[]>([
    { id: 1, url: `nms.${domain}` },
    { id: 2, url: `helpdesk.${domain}` },
    { id: 3, url: `wiki.${domain}/noc-runbook` },
    { id: 4, url: `mail.${domain}` },
  ]);
  const [tab, setTab] = useState(4);
  const [sessions, setSessions] = useState<SshSession[]>([]);
  const [session, setSession] = useState<number | null>(null);
  const [files, setFiles] = useState<CodeFile[]>(() => scenario.files.map((file) => ({ ...file })));
  const [readMail, setReadMail] = useState(0);
  const [, setLabVersion] = useState(0);
  const seen = useRef({ tickets: state.tickets.length, messages: state.messages.length });

  const openApp = (app: AppId) => {
    setStart(false);
    shift.mark(`app:${app}`);
    const top = z + 1;
    setZ(top);
    setFocus(app);
    setWindows((current) => {
      const existing = current[app];
      if (existing) return { ...current, [app]: { ...existing, minimized: false, z: top } };
      const count = Object.keys(current).length;
      return {
        ...current,
        // On guided shifts, leave room on the right for Marcus's notes.
        [app]: { id: app, title: APPS[app].title, x: 140 + count * 36, y: 50 + count * 30, w: Math.min(APPS[app].w, window.innerWidth - (scenario.guide ? 620 : 120)), h: Math.min(APPS[app].h, window.innerHeight - 130), z: top, minimized: false, maximized: false },
      };
    });
  };
  const openUrl = (url: string) => {
    const existing = tabs.find((item) => item.url === url);
    if (existing) setTab(existing.id);
    else {
      const id = Math.max(0, ...tabs.map((item) => item.id)) + 1;
      setTabs([...tabs, { id, url }]);
      setTab(id);
    }
    openApp("browser");
  };

  // New tickets and new email pop up as notifications, like the real desktop.
  useEffect(() => {
    const before = seen.current;
    const fresh: Toast[] = [];
    for (const ticket of state.tickets.slice(before.tickets)) {
      fresh.push({ id: Math.random(), title: `ServiceDesk · New ticket #${ticket.id}`, body: ticket.title, open: () => openUrl(`helpdesk.${domain}/ticket/${ticket.id}`) });
    }
    for (const message of state.messages.slice(before.messages)) {
      const person = scenario.people[message.from];
      fresh.push({ id: Math.random(), title: `Mail · ${person?.name ?? message.from}`, body: message.subject ?? message.text.replace(/^[^:]{2,40}: /, ""), open: () => openUrl(`mail.${domain}`) });
    }
    seen.current = { tickets: state.tickets.length, messages: state.messages.length };
    if (!fresh.length) return;
    playSound(state.tickets.length > before.tickets ? "wrong" : "correct");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToasts((current) => [...current, ...fresh].slice(-4));
    const ids = fresh.map((toast) => toast.id);
    const timer = window.setTimeout(() => setToasts((current) => current.filter((toast) => !ids.includes(toast.id))), 7000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.tickets.length, state.messages.length]);

  const unreadMail = state.messages.length - readMail;
  const unacknowledged = state.tickets.filter((ticket) => ticket.ackAt === null && ticket.status !== "resolved").length;
  const activeAlerts = state.alerts.filter((alert) => alert.clearedAt === null).length;
  // The desktop icon Marcus is pointing at on a guided shift.
  const target = shift.guideStep()?.target;
  const glow = (id: string) => (target === id ? "ring-2 ring-amber-300 animate-pulse" : "");
  const idle = !state.tickets.some((ticket) => ticket.status !== "resolved") && shift.nextEventAt() !== null && !state.complete;

  const update = (id: string, patch: Partial<WindowState>) => setWindows((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  const raise = (id: string) => {
    if (focus === id && windows[id]?.z === z) return;
    const top = z + 1;
    setZ(top);
    setFocus(id);
    update(id, { z: top });
  };

  const content = (app: AppId) => {
    switch (app) {
      case "browser":
        return <Browser shift={shift} tabs={tabs} active={tab} setTabs={setTabs} setActive={setTab} readMail={(count) => setReadMail(count)} />;
      case "terminal":
        return (
          <LabConsole
            lab={shift.lab}
            device={scenario.workstation}
            tabs={[scenario.workstation]}
            bare
            started
            onStart={() => undefined}
            onReset={() => undefined}
            onChange={() => setLabVersion((value) => value + 1)}
            screenHeight="h-full"
          />
        );
      case "ssh":
        return <SshClient shift={shift} sessions={sessions} setSessions={setSessions} active={session} setActive={setSession} onChange={() => setLabVersion((value) => value + 1)} />;
      case "code":
        return <CodeEditor shift={shift} files={files} setFiles={setFiles} />;
      case "vault":
        return <Vault shift={shift} />;
    }
  };

  const titleOf = (app: AppId) => {
    if (app === "terminal") return `Terminal · ${shift.lab.displayName(scenario.workstation)} (your workstation)`;
    if (app === "ssh") {
      const current = sessions.find((item) => item.key === session);
      return current ? `SSH Client · ${shift.lab.displayName(current.device)}${current.via === "oob" ? " (console server)" : ""}` : "SSH Client";
    }
    if (app === "code") return "Code · noc-scripts";
    if (app === "vault") return "Vault · Network operations";
    return "Browser";
  };

  return (
    <div className="fixed inset-0 z-[70] overflow-hidden text-white" role="dialog" aria-modal="true" aria-label={`${scenario.company} NOC workstation`}>
      {/* Wallpaper */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_10%,#1d4e63_0%,transparent_55%),radial-gradient(ellipse_at_85%_80%,#3b2a6b_0%,transparent_50%),linear-gradient(160deg,#0b1d2a,#101828_60%,#0d1220)]" />

      {/* Desktop icons */}
      <div className="absolute left-3 top-3 grid gap-2 max-lg:hidden">
        {(
          [
            ["browser", "Browser", () => openApp("browser")],
            ["mail", "Mail", () => openUrl(`mail.${domain}`)],
            ["terminal", "Terminal", () => openApp("terminal")],
            ["ssh", "SSH Client", () => openApp("ssh")],
            ["code", "Code", () => openApp("code")],
            ["vault", "Vault", () => openApp("vault")],
            ["wiki", "Runbook", () => openUrl(`wiki.${domain}/noc-runbook`)],
          ] as [string, string, () => void][]
        ).map(([id, label, action]) => (
          <button key={id} type="button" onDoubleClick={action} onClick={compact ? action : undefined} className={`flex w-20 flex-col items-center gap-1 rounded-md p-2 text-[0.6875rem] text-white/90 hover:bg-white/10 ${glow(id)}`}>
            {id === "mail" ? (
              <MailIcon className="h-9 w-9" />
            ) : id === "wiki" ? (
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold">W</span>
            ) : (
              APPS[id as AppId].icon("h-9 w-9")
            )}
            <span className="drop-shadow">{label}</span>
          </button>
        ))}
      </div>

      {/* Windows */}
      <div className="pointer-events-none absolute inset-x-0 top-0 bottom-12">
        {(Object.keys(windows) as AppId[]).map((app) => (
          <WindowFrame
            key={app}
            win={{ ...windows[app], title: titleOf(app) }}
            icon={APPS[app].icon("h-4 w-4")}
            active={focus === app}
            compact={compact}
            onFocus={() => raise(app)}
            onMove={(x, y) => update(app, { x, y })}
            onMinimize={() => update(app, { minimized: true })}
            onMaximize={() => update(app, { maximized: !windows[app].maximized })}
            onClose={() =>
              setWindows((current) => {
                const next = { ...current };
                delete next[app];
                return next;
              })
            }
          >
            {content(app)}
          </WindowFrame>
        ))}
      </div>

      <GuidePanel shift={shift} />

      {/* Notifications */}
      <div className="absolute bottom-14 right-3 z-[9998] flex w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-2">
        {toasts.map((toast) => (
          <button
            key={toast.id}
            type="button"
            onClick={() => {
              toast.open();
              setToasts((current) => current.filter((item) => item.id !== toast.id));
            }}
            className="rounded-lg border border-white/15 bg-[#2b2b30]/95 p-3 text-left shadow-2xl backdrop-blur"
          >
            <p className="text-[0.6875rem] font-semibold text-white/60">{toast.title}</p>
            <p className="mt-1 line-clamp-3 text-xs leading-5 text-white/90">{toast.body}</p>
          </button>
        ))}
      </div>

      {/* Start menu */}
      {start && (
        <div className="absolute bottom-14 left-1/2 z-[9999] w-[22rem] max-w-[calc(100vw-1.5rem)] -translate-x-1/2 rounded-xl border border-white/15 bg-[#202024]/95 p-4 shadow-2xl backdrop-blur">
          <p className="text-xs font-semibold text-white/60">Pinned</p>
          <div className="mt-3 grid grid-cols-5 gap-2">
            {(["browser", "terminal", "ssh", "code", "vault"] as AppId[]).map((app) => (
              <button key={app} type="button" onClick={() => openApp(app)} className="flex flex-col items-center gap-1.5 rounded-md p-2 text-[0.6875rem] hover:bg-white/10">
                {APPS[app].icon("h-8 w-8")}
                {APPS[app].title}
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-1 border-t border-white/10 pt-3 text-xs">
            <button type="button" onClick={() => setPaused(!paused)} className="block w-full rounded px-2 py-1.5 text-left hover:bg-white/10">
              {paused ? "▶ Resume the shift clock" : "⏸ Pause the shift clock"}
            </button>
            {idle && (
              <button
                type="button"
                onClick={() => {
                  shift.skipAhead();
                  setStart(false);
                }}
                className="block w-full rounded px-2 py-1.5 text-left hover:bg-white/10"
              >
                ⏩ Nothing open: skip ahead to the next event
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setStart(false);
                openUrl(`helpdesk.${domain}/handover`);
              }}
              className="block w-full rounded px-2 py-1.5 text-left text-red-200 hover:bg-white/10"
            >
              ⏻ End shift: write your handover
            </button>
          </div>
          <p className="mt-3 border-t border-white/10 pt-3 text-[0.6875rem] text-white/45">Signed in as NOC technician · {scenario.company}</p>
        </div>
      )}

      {/* Taskbar */}
      <div className="absolute inset-x-0 bottom-0 z-[9999] flex h-12 select-none items-center border-t border-white/10 bg-[#1c1c20]/90 px-2 backdrop-blur-xl">
        <div className="hidden flex-1 items-center gap-2 pl-2 text-[0.6875rem] text-white/60 sm:flex">
          <span className={`h-2 w-2 rounded-full ${activeAlerts ? "animate-pulse bg-red-500" : "bg-emerald-500"}`} />
          {activeAlerts ? `${activeAlerts} active alert${activeAlerts === 1 ? "" : "s"}` : "All checks passing"}
        </div>
        <div className="flex flex-1 items-center justify-center gap-1 sm:flex-none">
          <button type="button" onClick={() => setStart(!start)} aria-label="Start" className={`rounded-md p-2 hover:bg-white/10 ${start ? "bg-white/10" : ""}`}>
            <StartIcon />
          </button>
          {(["browser", "terminal", "ssh", "code", "vault"] as AppId[]).map((app) => {
            const win = windows[app];
            return (
              <button
                key={app}
                type="button"
                onClick={() => (win && !win.minimized && focus === app ? update(app, { minimized: true }) : openApp(app))}
                aria-label={APPS[app].title}
                className={`relative rounded-md p-2 hover:bg-white/10 ${win && !win.minimized && focus === app ? "bg-white/10" : ""} ${glow(app)}`}
              >
                {APPS[app].icon("h-6 w-6")}
                {win && <span className={`absolute bottom-0.5 left-1/2 h-[3px] -translate-x-1/2 rounded-full bg-sky-400 ${focus === app && !win.minimized ? "w-4" : "w-1.5 bg-white/50"}`} />}
                {app === "browser" && unreadMail + unacknowledged > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[0.5625rem] font-bold">{unreadMail + unacknowledged}</span>
                )}
              </button>
            );
          })}
        </div>
        <div className="flex flex-1 items-center justify-end gap-3 pr-2 text-xs">
          <button type="button" onClick={() => openUrl(`helpdesk.${domain}`)} className="relative rounded p-1.5 hover:bg-white/10" aria-label="Tickets">
            <BellIcon />
            {unacknowledged > 0 && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-400" />}
          </button>
          <span className="text-right leading-4">
            <span style={MONO} className="block tabular-nums">
              {shift.clock().slice(4)}
              {paused && <span className="ml-1 text-amber-300">⏸</span>}
            </span>
            <span className="block text-[0.625rem] text-white/55">{scenario.day} · shift</span>
          </span>
        </div>
      </div>
    </div>
  );
}
