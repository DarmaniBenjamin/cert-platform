"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Avatar } from "../art";
import type { NocShift } from "@/lib/noc/engine";
import { TopologyDiagram } from "@/components/labs/topology-diagram";
import { AlertFeed, Changes, MONO, SiteBoard, TicketDetail, TicketList } from "../noc-parts";

/** The company's internal web apps, as the workstation's browser shows them. */
export function siteTitle(url: string, shift: NocShift) {
  const host = url.split("/")[0];
  const domain = shift.scenario.domain;
  if (host === `nms.${domain}`) return "Netwatch · Monitoring";
  if (host === `helpdesk.${domain}`) return url.includes("/changes") ? "ServiceDesk · Change calendar" : url.includes("/handover") ? "ServiceDesk · Shift handover" : "ServiceDesk · Tickets";
  if (host === `mail.${domain}`) return "Mail · Inbox";
  if (host === `wiki.${domain}`) return "Wiki · NOC runbook";
  if (host === "start") return "New tab";
  return "Site can't be reached";
}

function AppBar({ name, tone, children }: { name: string; tone: string; children?: ReactNode }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5 ${tone}`}>
      <span className="text-sm font-bold tracking-tight text-white">{name}</span>
      {children}
    </div>
  );
}

export function Site({ url, shift, go, readMail }: { url: string; shift: NocShift; go: (url: string) => void; readMail: (count: number) => void }) {
  const domain = shift.scenario.domain;
  const host = url.split("/")[0];
  // What the student has looked at (the guided shifts wait for some of it).
  useEffect(() => shift.mark(`url:${url}`), [shift, url]);
  if (host === "start") return <StartPage shift={shift} go={go} />;
  if (host === `nms.${domain}`) return <Nms shift={shift} />;
  if (host === `helpdesk.${domain}`) return <Helpdesk shift={shift} url={url} go={go} />;
  if (host === `mail.${domain}`) return <Webmail shift={shift} readMail={readMail} />;
  if (host === `wiki.${domain}`) return <Wiki shift={shift} />;
  return (
    <div className="flex h-full flex-col items-center justify-center bg-[#202124] p-6 text-center text-white/80">
      <p className="text-2xl">This site can&apos;t be reached</p>
      <p className="mt-3 text-sm text-white/50">
        <span style={MONO}>{host}</span>&apos;s server IP address could not be found.
      </p>
      <p className="mt-1 text-xs text-white/40">This workstation can only reach the company&apos;s internal sites tonight.</p>
    </div>
  );
}

function StartPage({ shift, go }: { shift: NocShift; go: (url: string) => void }) {
  const domain = shift.scenario.domain;
  const tiles = [
    ["Monitoring", `nms.${domain}`, "bg-teal-600"],
    ["Helpdesk", `helpdesk.${domain}`, "bg-violet-600"],
    ["Change calendar", `helpdesk.${domain}/changes`, "bg-amber-600"],
    ["Mail", `mail.${domain}`, "bg-blue-600"],
    ["Wiki", `wiki.${domain}/noc-runbook`, "bg-emerald-600"],
  ];
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 bg-[#202124] p-6">
      <p className="text-xl font-semibold text-white/85">{shift.scenario.company}</p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {tiles.map(([label, target, tone]) => (
          <button key={label} type="button" onClick={() => go(target)} className="flex w-28 flex-col items-center gap-2 rounded-xl p-3 text-xs text-white/80 hover:bg-white/10">
            <span className={`flex h-12 w-12 items-center justify-center rounded-full text-lg font-bold text-white ${tone}`}>{label[0]}</span>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Nms({ shift }: { shift: NocShift }) {
  const [view, setView] = useState<"dashboard" | "map">("dashboard");
  const active = shift.state.alerts.filter((alert) => alert.clearedAt === null).length;
  return (
    <div className="flex h-full flex-col bg-[#0e1513] text-white">
      <AppBar name="Netwatch NMS" tone="bg-teal-800">
        {(["dashboard", "map"] as const).map((item) => (
          <button key={item} type="button" onClick={() => setView(item)} className={`text-xs font-semibold ${view === item ? "text-white" : "text-white/60 hover:text-white"}`}>
            {item === "dashboard" ? "Dashboard" : "Network map"}
          </button>
        ))}
        <span className="ml-auto text-xs text-white/80">
          {active} active alert{active === 1 ? "" : "s"} · polling every 20 s
        </span>
      </AppBar>
      {view === "dashboard" ? (
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
          <div>
            <p className="mb-2 text-[0.625rem] font-semibold uppercase tracking-[0.2em] text-white/50">Sites</p>
            <SiteBoard shift={shift} />
          </div>
          <div>
            <p className="mb-2 text-[0.625rem] font-semibold uppercase tracking-[0.2em] text-white/50">Event log</p>
            <AlertFeed shift={shift} />
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto bg-white p-4 dark:bg-[#101816]">
          <TopologyDiagram lab={shift.lab} />
        </div>
      )}
    </div>
  );
}

function Helpdesk({ shift, url, go }: { shift: NocShift; url: string; go: (url: string) => void }) {
  const domain = shift.scenario.domain;
  const match = url.match(/\/ticket\/(\d+)/);
  const changes = url.includes("/changes");
  const handover = url.includes("/handover");
  const open = shift.state.tickets.filter((ticket) => ticket.status !== "resolved").length;
  return (
    <div className="flex h-full flex-col bg-[#12111a] text-white">
      <AppBar name="ServiceDesk" tone="bg-violet-800">
        <button type="button" onClick={() => go(`helpdesk.${domain}`)} className={`text-xs font-semibold ${!changes && !handover ? "text-white" : "text-white/60 hover:text-white"}`}>
          Tickets ({open} open)
        </button>
        <button type="button" data-guide="changes" onClick={() => go(`helpdesk.${domain}/changes`)} className={`text-xs font-semibold ${changes ? "text-white" : "text-white/60 hover:text-white"}`}>
          Change calendar
        </button>
        <button type="button" data-guide="handover" onClick={() => go(`helpdesk.${domain}/handover`)} className={`text-xs font-semibold ${handover ? "text-white" : "text-white/60 hover:text-white"}`}>
          Shift handover
        </button>
        <span className="ml-auto text-xs text-white/70">Signed in as NOC technician</span>
      </AppBar>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="mx-auto max-w-3xl">
          {handover ? (
            <Handover shift={shift} />
          ) : changes ? (
            <Changes shift={shift} />
          ) : match && shift.ticket(Number(match[1])) ? (
            <TicketDetail key={match[1]} shift={shift} id={Number(match[1])} onBack={() => go(`helpdesk.${domain}`)} />
          ) : (
            <TicketList shift={shift} onOpen={(id) => go(`helpdesk.${domain}/ticket/${id}`)} />
          )}
        </div>
      </div>
    </div>
  );
}

const subjectOf = (message: { text: string; subject?: string }) => {
  if (message.subject) return message.subject;
  const body = message.text.replace(/^[^:]{2,40}: /, "");
  return body.length > 64 ? `${body.slice(0, 61)}…` : body;
};

function Webmail({ shift, readMail }: { shift: NocShift; readMail: (count: number) => void }) {
  const messages = shift.state.messages.map((message, index) => ({ ...message, index })).reverse();
  const [open, setOpen] = useState<number | null>(null);
  // Until one is picked, the newest message is shown.
  const shown = open ?? messages[0]?.index ?? null;
  const current = shown !== null ? shift.state.messages[shown] : null;
  const person = current ? shift.scenario.people[current.from] : null;
  // Whose email the student has actually had open (Monday's guide waits for Marcus's).
  useEffect(() => {
    if (current === null || shown === null) return;
    shift.mark(`read:${current.from}`);
    shift.mark(`readmsg:${shown}`);
  }, [shift, current, shown]);
  return (
    <div className="flex h-full flex-col bg-[#f3f4f6] text-slate-900">
      <AppBar name="Mail" tone="bg-blue-700">
        <span className="text-xs text-white/80">noc@{shift.scenario.domain}</span>
      </AppBar>
      <div className="grid min-h-0 flex-1 md:grid-cols-[18rem_minmax(0,1fr)]">
        <ul className="min-h-0 overflow-y-auto border-r border-slate-200 bg-white">
          {messages.map((message) => {
            const from = shift.scenario.people[message.from];
            return (
              <li key={message.index}>
                <button
                  type="button"
                  data-guide={`mail-${message.from}`}
                  onClick={() => {
                    setOpen(message.index);
                    readMail(shift.state.messages.length);
                  }}
                  className={`flex w-full items-center gap-2.5 border-b border-slate-100 px-3 py-2.5 text-left ${shown === message.index ? "bg-blue-50" : "hover:bg-slate-50"}`}
                >
                  <Avatar person={message.from} name={from?.name ?? message.from} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-xs font-semibold">{from?.name ?? message.from}</span>
                      <span style={MONO} className="shrink-0 text-[0.625rem] text-slate-500">
                        {shift.clock(message.at).slice(4)}
                      </span>
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-slate-600">{subjectOf(message)}</span>
                  </span>
                </button>
              </li>
            );
          })}
          {!messages.length && <li className="p-4 text-xs text-slate-500">Your inbox is empty.</li>}
        </ul>
        <div className="min-h-0 overflow-y-auto p-5">
          {current ? (
            <article className="mx-auto max-w-2xl rounded-lg bg-white p-5 shadow-sm">
              <h2 className="text-base font-semibold">{subjectOf(current)}</h2>
              <div className="mt-3 flex items-center gap-3">
                <Avatar person={current.from} name={person?.name ?? current.from} size="h-10 w-10" />
                <p className="text-xs text-slate-500">
                  From <span className="font-semibold text-slate-700">{person?.name ?? current.from}</span> ({person?.role})
                  <br />
                  to noc@{shift.scenario.domain} · {shift.clock(current.at)}
                </p>
              </div>
              <p className="mt-4 whitespace-pre-line text-sm leading-6 text-slate-800">{current.text.replace(/^[^:]{2,40}: /, "")}</p>
            </article>
          ) : (
            <p className="text-sm text-slate-500">Select a message.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function Wiki({ shift }: { shift: NocShift }) {
  return (
    <div className="flex h-full flex-col bg-white text-slate-900">
      <AppBar name="Team Wiki" tone="bg-emerald-700">
        <span className="text-xs text-white/85">Network › Operations › NOC runbook</span>
      </AppBar>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6">
        <article className="mx-auto max-w-3xl">
          <h1 className="text-2xl font-semibold">NOC runbook</h1>
          <p className="mt-1 text-xs text-slate-500">Maintained by Marcus Joseph · read this before your first shift</p>
          {shift.scenario.runbook.map((section) => (
            <section key={section.title} data-guide={`rb-${section.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} className="mt-6 rounded-sm">
              <h2 className="border-b border-slate-200 pb-1 text-base font-semibold">{section.title}</h2>
              <ul className="mt-2 space-y-1.5 text-sm leading-6 text-slate-700">
                {section.lines.map((line) => (
                  <li key={line} style={/\s{3,}/.test(line) ? MONO : undefined} className={/\s{3,}/.test(line) ? "whitespace-pre-wrap text-xs" : ""}>
                    {line}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </article>
      </div>
    </div>
  );
}

/** The end-of-shift handover: a few lines for the next shift. Submitting it ends the shift. */
function Handover({ shift }: { shift: NocShift }) {
  const [text, setText] = useState("");
  const open = shift.state.tickets.filter((ticket) => ticket.status !== "resolved");
  const ready = text.trim().length >= 40;
  return (
    <div className="space-y-3 text-sm">
      <div>
        <p className="text-base font-semibold">Shift handover</p>
        <p className="mt-1 text-xs leading-5 text-white/60">{shift.scenario.handover.prompt}</p>
      </div>
      <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs leading-5 text-white/70">
        <p className="font-semibold text-white/85">Tonight&apos;s tickets</p>
        {shift.state.tickets.length ? (
          <ul className="mt-1 space-y-0.5">
            {shift.state.tickets.map((ticket) => (
              <li key={ticket.id} style={MONO}>
                #{ticket.id} {ticket.title} · {ticket.status}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1">None yet.</p>
        )}
      </div>
      {open.length > 0 && (
        <p className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-xs leading-5 text-amber-100">
          {open.length === 1 ? "One ticket is" : `${open.length} tickets are`} still open. You can still hand over (say who has them and what&apos;s left to do), but they&apos;ll count as not
          resolved in the debrief.
        </p>
      )}
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={7}
        placeholder="#4101 ... what broke, why, what you did. Anything still open, and who has it."
        className="w-full resize-y rounded-lg border border-white/15 bg-black/30 p-3 text-sm leading-6 text-white outline-none placeholder:text-white/30 focus:border-violet-400"
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!ready}
          onClick={() => shift.submitHandover(text)}
          className="rounded-md bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Submit handover and end shift
        </button>
        {!ready && <span className="text-xs text-white/45">A few lines, at least a sentence or two.</span>}
      </div>
    </div>
  );
}
