"use client";

import { useState } from "react";
import type { Escalation, NocShift, Severity, Ticket } from "@/lib/noc/engine";

export const SEVERITY: Record<Severity, { label: string; dot: string; text: string; ring: string }> = {
  critical: { label: "Critical", dot: "bg-red-500", text: "text-red-300", ring: "border-red-500/50 bg-red-500/10" },
  major: { label: "Major", dot: "bg-orange-500", text: "text-orange-300", ring: "border-orange-500/50 bg-orange-500/10" },
  minor: { label: "Minor", dot: "bg-amber-400", text: "text-amber-200", ring: "border-amber-400/50 bg-amber-400/10" },
  info: { label: "Info", dot: "bg-sky-400", text: "text-sky-300", ring: "border-sky-400/50 bg-sky-400/10" },
};

const STATUS: Record<Ticket["status"], string> = {
  new: "bg-red-500/20 text-red-200",
  acknowledged: "bg-amber-400/20 text-amber-100",
  escalated: "bg-violet-500/25 text-violet-100",
  resolved: "bg-emerald-500/20 text-emerald-200",
};

export const MONO = { fontFamily: 'var(--font-code), ui-monospace, SFMono-Regular, Menlo, monospace' };

/** Each site with its devices, green/amber/red from the alerts that are active right now. */
export function SiteBoard({ shift }: { shift: NocShift }) {
  const { scenario, state } = shift;
  const active = state.alerts.filter((alert) => alert.clearedAt === null);
  return (
    <div className="space-y-2">
      {scenario.sites.map((site) => {
        const alerts = active.filter((alert) => shift.monitor(alert.monitor).site === site.id);
        const worst = alerts.reduce<Severity | null>((acc, alert) => {
          const severity = shift.monitor(alert.monitor).severity;
          const order: Severity[] = ["critical", "major", "minor", "info"];
          return acc === null || order.indexOf(severity) < order.indexOf(acc) ? severity : acc;
        }, null);
        const tone = worst === null ? "bg-emerald-500" : worst === "info" ? "bg-sky-400" : SEVERITY[worst].dot;
        return (
          <div key={site.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-white">{site.name}</p>
              <span className="flex items-center gap-1.5 text-[0.625rem] uppercase tracking-wider text-white/50">
                <span className={`h-2 w-2 rounded-full ${tone} ${worst && worst !== "info" ? "animate-pulse" : ""}`} />
                {worst === null ? "OK" : worst === "info" ? "Info" : SEVERITY[worst].label}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {site.devices.map((id) => {
                const label = shift.lab.devices[id].label;
                const down = alerts.some((alert) => shift.monitor(alert.monitor).source.startsWith(label));
                return (
                  <span key={id} style={MONO} className={`rounded px-1.5 py-0.5 text-[0.625rem] ${down ? "bg-red-500/20 text-red-200" : "bg-white/[0.06] text-white/60"}`}>
                    {label}
                  </span>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** The alert stream, newest first, like a monitoring system's event view. */
export function AlertFeed({ shift }: { shift: NocShift }) {
  const alerts = [...shift.state.alerts].reverse();
  if (!alerts.length) return <p className="px-1 py-4 text-xs text-white/40">No alerts. All monitored checks are passing.</p>;
  return (
    <ul className="space-y-1.5">
      {alerts.map((alert) => {
        const monitor = shift.monitor(alert.monitor);
        const style = SEVERITY[monitor.severity];
        const cleared = alert.clearedAt !== null;
        return (
          <li key={alert.id} className={`rounded-md border px-2.5 py-2 text-[0.6875rem] leading-4 ${cleared ? "border-white/10 bg-transparent opacity-55" : style.ring}`}>
            <div className="flex items-center justify-between gap-2">
              <span style={MONO} className="text-white/45">
                {shift.clock(alert.openedAt).slice(4)}
              </span>
              <span className={`font-semibold uppercase tracking-wider ${cleared ? "text-emerald-300" : style.text}`}>{cleared ? `Cleared ${shift.clock(alert.clearedAt!).slice(4)}` : style.label}</span>
            </div>
            <p className="mt-1 text-white">
              <span style={MONO} className="font-semibold">
                {monitor.source}
              </span>{" "}
              <span className="text-white/75">{monitor.message}</span>
            </p>
            <p className="mt-0.5 text-white/40">Ticket #{alert.ticket}</p>
          </li>
        );
      })}
    </ul>
  );
}

export function TicketList({ shift, onOpen }: { shift: NocShift; onOpen: (id: number) => void }) {
  const tickets = [...shift.state.tickets].sort((a, b) => Number(a.status === "resolved") - Number(b.status === "resolved") || b.createdAt - a.createdAt);
  if (!tickets.length) return <p className="py-4 text-xs text-white/40">No tickets yet. When monitoring raises an alert, a ticket opens here.</p>;
  return (
    <ul className="space-y-2">
      {tickets.map((ticket) => (
        <li key={ticket.id}>
          <button
            type="button"
            data-guide="ticket-row"
            onClick={() => onOpen(ticket.id)}
            className="w-full rounded-lg border border-white/10 bg-white/[0.03] p-3 text-left transition hover:border-emerald-400/50"
          >
            <div className="flex items-center justify-between gap-2 text-[0.625rem]">
              <span style={MONO} className="text-white/50">
                #{ticket.id} · {shift.clock(ticket.createdAt).slice(4)}
              </span>
              <span className={`rounded-full px-2 py-0.5 font-semibold uppercase tracking-wider ${STATUS[ticket.status]}`}>{ticket.status}</span>
            </div>
            <p className="mt-1.5 flex items-start gap-2 text-xs leading-5 text-white">
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${SEVERITY[ticket.severity].dot}`} />
              {ticket.title}
            </p>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** One ticket: its alerts, notes, escalation and closing it. */
export function TicketDetail({ shift, id, onBack }: { shift: NocShift; id: number; onBack: () => void }) {
  const ticket = shift.ticket(id)!;
  const [note, setNote] = useState("");
  const [to, setTo] = useState<Escalation | "">("");
  const [cause, setCause] = useState("");
  const [resolution, setResolution] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Guided shifts: a wrong root cause gets a friendly second look (and can still be submitted).
  const [check, setCheck] = useState<string | null>(null);
  const alerts = shift.alertsFor(ticket);
  const active = alerts.filter((alert) => alert.clearedAt === null).length;
  const closed = ticket.status === "resolved";
  const input = "w-full rounded-md border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white outline-none placeholder:text-white/30 focus:border-emerald-400";

  return (
    <div className="space-y-4 text-xs">
      <button type="button" onClick={onBack} className="text-white/55 hover:text-white">
        ← All tickets
      </button>
      <div>
        <div className="flex flex-wrap items-center gap-2 text-[0.625rem]">
          <span style={MONO} className="text-white/50">
            #{ticket.id}
          </span>
          <span className={`rounded-full px-2 py-0.5 font-semibold uppercase tracking-wider ${STATUS[ticket.status]}`}>{ticket.status}</span>
          <span className={`font-semibold uppercase tracking-wider ${SEVERITY[ticket.severity].text}`}>{SEVERITY[ticket.severity].label}</span>
        </div>
        <p className="mt-1.5 text-sm font-semibold leading-5 text-white">{ticket.title}</p>
        <p className="mt-1 text-white/45">
          {shift.scenario.sites.find((site) => site.id === ticket.site)?.name} · opened {shift.clock(ticket.createdAt).slice(4)}
          {ticket.ackAt !== null ? ` · acknowledged ${shift.clock(ticket.ackAt).slice(4)}` : ""}
        </p>
      </div>

      {ticket.ackAt === null && !closed && (
        <button type="button" data-guide="ack" onClick={() => shift.acknowledge(id)} className="w-full rounded-md bg-amber-400 py-2 text-xs font-semibold text-black hover:bg-amber-300">
          Acknowledge: I&apos;m on it
        </button>
      )}

      <div>
        <p className="mb-1.5 font-semibold text-white/70">Alerts ({active} active)</p>
        <ul className="space-y-1">
          {alerts.map((alert) => {
            const monitor = shift.monitor(alert.monitor);
            return (
              <li key={alert.id} className="flex items-start gap-2 leading-4">
                <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${alert.clearedAt === null ? SEVERITY[monitor.severity].dot : "bg-emerald-500"}`} />
                <span className={alert.clearedAt === null ? "text-white/85" : "text-white/40 line-through"}>
                  <span style={MONO}>{monitor.source}</span> {monitor.message}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <p className="mb-1.5 font-semibold text-white/70">Work notes</p>
        {ticket.notes.length ? (
          <ul className="mb-2 space-y-1.5">
            {ticket.notes.map((item, index) => (
              <li key={index} className="rounded-md bg-white/[0.05] px-2.5 py-1.5 leading-5 text-white/85">
                <span style={MONO} className="mr-1.5 text-white/40">
                  {shift.clock(item.at).slice(4)}
                </span>
                {item.text}
              </li>
            ))}
          </ul>
        ) : null}
        {ticket.escalations.map((item, index) => (
          <p key={index} className="mb-1 text-violet-200">
            <span style={MONO} className="mr-1.5 text-white/40">
              {shift.clock(item.at).slice(4)}
            </span>
            Escalated to {shift.scenario.escalations.find((option) => option.id === item.to)?.label}
          </p>
        ))}
        {!closed && (
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              shift.note(id, note);
              setNote("");
            }}
          >
            <input data-guide="note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="What did you check or find?" className={input} />
            <button type="submit" disabled={!note.trim()} className="shrink-0 rounded-md border border-white/20 px-3 text-white disabled:opacity-40">
              Add
            </button>
          </form>
        )}
      </div>

      {!closed && (
        <div data-guide="escalate">
          <p className="mb-1.5 font-semibold text-white/70">Escalate or inform</p>
          <div className="flex gap-2">
            <select value={to} onChange={(event) => setTo(event.target.value as Escalation)} className={input}>
              <option value="">Choose who…</option>
              {shift.scenario.escalations.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!to}
              onClick={() => {
                if (to) shift.escalate(id, to);
                setTo("");
              }}
              className="shrink-0 rounded-md border border-violet-400/50 px-3 text-violet-100 disabled:opacity-40"
            >
              Send
            </button>
          </div>
          <p className="mt-1 text-[0.625rem] text-white/40">Replies arrive in Messages.</p>
        </div>
      )}

      {closed ? (
        <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 leading-5 text-emerald-100">
          <p className="font-semibold">Resolved {shift.clock(ticket.resolvedAt!).slice(4)}</p>
          <p className="mt-1 text-emerald-100/80">Cause: {shift.scenario.causes.find((item) => item.id === ticket.cause)?.label}</p>
          <p className="mt-1 text-emerald-100/80">{ticket.resolution}</p>
        </div>
      ) : (
        <form
          data-guide="resolve"
          className="space-y-2 rounded-lg border border-white/10 p-3"
          onSubmit={(event) => {
            event.preventDefault();
            const incident = shift.scenario.incidents.find((item) => item.id === ticket.incident);
            if (shift.scenario.guide && incident && cause && cause !== incident.cause && check !== cause) {
              const label = shift.scenario.causes.find((item) => item.id === cause)?.label ?? cause;
              setCheck(cause);
              const tip = shift.scenario.guide?.find((step) => step.id === "resolve")?.hints?.[0] ?? incident.replies?.oncall?.replace(/^[^:]+: /, "") ?? "";
              setError(`Marcus: "Hmm, ${label.toLowerCase()}? The cause is why it broke, not what you did. ${tip}" Change the cause if you like, or press Resolve again to keep yours.`);
              return;
            }
            setError(shift.resolve(id, cause, resolution));
          }}
        >
          <p className="font-semibold text-white/70">Resolve</p>
          <select
            value={cause}
            onChange={(event) => {
              setCause(event.target.value);
              setError(null);
            }}
            className={input}
          >
            <option value="">Root cause…</option>
            {shift.scenario.causes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <textarea
            value={resolution}
            onChange={(event) => setResolution(event.target.value)}
            rows={3}
            placeholder="What was wrong and what fixed it (for the next shift)"
            className={input}
          />
          {error && <p className={`rounded-md px-2.5 py-2 leading-5 ${check ? "bg-amber-400/15 text-amber-100" : "bg-red-500/15 text-red-200"}`}>{error}</p>}
          <button type="submit" className="w-full rounded-md bg-emerald-500 py-2 text-xs font-semibold text-black hover:bg-emerald-400">
            Resolve ticket
          </button>
        </form>
      )}
    </div>
  );
}

export function Messages({ shift }: { shift: NocShift }) {
  const messages = [...shift.state.messages].reverse();
  if (!messages.length) return <p className="py-4 text-xs text-white/40">No messages yet.</p>;
  return (
    <ul className="space-y-2.5">
      {messages.map((message, index) => {
        const person = shift.scenario.people[message.from];
        return (
          <li key={index} className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs leading-5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-semibold text-white">
                {person?.name ?? message.from}
                <span className="ml-1.5 font-normal text-white/40">{person?.role}</span>
              </p>
              <span style={MONO} className="shrink-0 text-[0.625rem] text-white/40">
                {shift.clock(message.at).slice(4)}
              </span>
            </div>
            <p className="mt-1 text-white/80">{message.text}</p>
          </li>
        );
      })}
    </ul>
  );
}

export function Changes({ shift }: { shift: NocShift }) {
  return (
    <div className="space-y-2.5 text-xs">
      <p className="text-white/45">Changes scheduled for tonight. When something breaks, check here first.</p>
      {shift.scenario.changes.map((change) => {
        const done = shift.state.fired.includes(change.event);
        return (
          <div key={change.id} data-guide="chg" className="rounded-lg border border-white/10 bg-white/[0.03] p-3 leading-5">
            <div className="flex items-center justify-between gap-2 text-[0.625rem]">
              <span style={MONO} className="font-semibold text-white">
                {change.id} · {change.device}
              </span>
              <span className={`rounded-full px-2 py-0.5 font-semibold uppercase tracking-wider ${done ? "bg-emerald-500/20 text-emerald-200" : "bg-white/10 text-white/60"}`}>
                {done ? "Implemented" : `Scheduled ${shift.clock(change.at).slice(4)}`}
              </span>
            </div>
            <p className="mt-1.5 text-white/85">{change.title}</p>
            <p className="mt-0.5 text-white/40">By {change.by}</p>
          </div>
        );
      })}
    </div>
  );
}
