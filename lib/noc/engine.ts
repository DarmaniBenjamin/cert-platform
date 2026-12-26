import { Lab } from "@/lib/netsim/lab";
import type { LabSpec } from "@/lib/netsim/labs";
import type { LabSnapshot } from "@/lib/netsim/lab";
import { applyLease } from "@/lib/netsim/pc";
import { sandbox } from "@/lib/netsim/checks";
import { connect, ping } from "@/lib/netsim/net";

/*
 * The NOC shift engine. It runs the simulated network on a clock: scenario events break things
 * (or bring new devices online), monitors poll the network's real state and raise and clear
 * alerts, and alerts open tickets the student works. Nothing here is scripted to "pass": an
 * alert clears only when the network really is healthy again, and anything the student breaks
 * by accident shows up as an unplanned alert of its own.
 */

export type Severity = "critical" | "major" | "minor" | "info";
export type Escalation = "carrier" | "oncall" | "vendor" | "manager";

export interface Person {
  name: string;
  role: string;
}

export interface Monitor {
  id: string;
  /** Where the alert says it comes from, e.g. "HQ-R1 Gi0/2". */
  source: string;
  site: string;
  severity: Severity;
  message: string;
  /** True while there is a problem. */
  failing: (lab: Lab, shift: NocShift) => boolean;
}

export interface Incident {
  id: string;
  site: string;
  /** Monitors whose alerts belong to this incident while it is open. */
  owns: string[];
  /** The right root-cause answer. */
  cause: string;
  /** Who should be told about it. For "carrier" the fault can only be fixed by escalating. */
  escalateTo?: Escalation;
  /** What each escalation target says back about this incident. */
  replies?: Partial<Record<Escalation, string>>;
  /** Action run a while after the right escalation (the carrier repairing its circuit). */
  repair?: { action: string; after: number; message: Message };
  debrief: { what: string; why: string; fix: string[] };
}

export interface Message {
  from: string;
  text: string;
  /** Email subject line. */
  subject?: string;
}

export interface ShiftEvent {
  id: string;
  /** Seconds into the shift. */
  at: number;
  /** Wait for this incident's ticket to be resolved first (then `delay` more seconds). */
  after?: string;
  /** Or wait for this flag (a guide step, `guide:<id>`), then `delay` more seconds. */
  afterFlag?: string;
  /** When it falls due, skip it quietly if this is true (e.g. "the queue is growing" once it's already fixed). */
  unless?: (shift: NocShift) => boolean;
  delay?: number;
  /** Incidents that open when this event fires. */
  starts?: string[];
  actions?: string[];
  messages?: Message[];
}

export interface Cause {
  id: string;
  label: string;
}

export interface Change {
  id: string;
  /** Seconds into the shift it is scheduled for (shown as a clock time). */
  at: number;
  /** The scenario event that carries it out. */
  event: string;
  device: string;
  title: string;
  by: string;
}

/**
 * One step of a guided shift: Marcus sitting next to you. The step is done when `done` is true
 * (the student really did it), never by clicking Next.
 */
export interface GuideStep {
  id: string;
  title: string;
  text: string;
  /** "Show me how": the exact commands or clicks, hidden until asked for. */
  how?: string[];
  /**
   * What to highlight, space-separated: desktop/taskbar icons (browser, mail, wiki, ssh, vault,
   * code, terminal) and elements marked data-guide in the apps (ack, changes, terminal-pane...).
   */
  target?: string;
  /** "Stuck?": a small hint, then a bigger one. After those, "how" gives the exact command. */
  hints?: string[];
  /** What to highlight once each hint is showing (same order as hints), on top of target. */
  hintTargets?: (string | undefined)[];
  /** A quick check: the step is done when the right option is picked. Wrong picks explain why. */
  quiz?: { question: string; options: { id: string; text: string; right?: boolean; why: string }[] };
  /** Can be skipped (it isn't graded). */
  optional?: boolean;
  /** Text to copy or type (first shift only): what a good note, resolution or handover looks like. */
  examples?: { label: string; text: string; pick?: boolean }[];
  done: (shift: NocShift) => boolean;
}

/** A story card with its illustration, shown once when `when` becomes true. */
export interface StoryBeat {
  id: string;
  /** Image name under public/noc (lib/noc/art.ts says which ones exist yet). */
  image: string;
  alt: string;
  title: string;
  text: string;
  when: (shift: NocShift) => boolean;
}

/** A line from a coworker that appears in the guide when `when` becomes true: jokes and friendly catches. */
export interface CoachLine {
  id: string;
  from?: string;
  text: string;
  /** "catch": a friendly correction, shown in amber. */
  kind?: "joke" | "catch";
  when: (shift: NocShift) => boolean;
}

export interface ShiftScenario {
  id: string;
  title: string;
  /** Where the shift sits in the week: day number, its name, how much help there is. */
  series?: { day: number; label: string; help: string; blurb: string };
  /** Guided shifts: the steps Marcus walks you through. */
  guide?: GuideStep[];
  /** The end-of-shift handover the student writes, and a model answer for the debrief. */
  handover: { prompt: string; example: string };
  /** Commands the shift practised, recapped in the debrief. */
  learn: { command: string; what: string }[];
  /** Illustrated story cards, jokes and catches (guided shifts). */
  story?: StoryBeat[];
  coach?: CoachLine[];
  /** A link to show live beside the terminal: red while it's down, animating to green when it comes back. */
  linkWatch?: {
    device: string;
    port: string;
    peer: string;
    show: (shift: NocShift) => boolean;
    /** When the port's name (and `detail`) may appear: only once the student has found it. */
    reveal: (shift: NocShift) => boolean;
    /** Heading, e.g. "Bayside link". */
    title?: string;
    /** Is it working? Default: the port is up/up. (A port can be up and still wrong, e.g. in the wrong VLAN.) */
    healthy?: (shift: NocShift) => boolean;
    /** The status line under the picture, before/after `reveal`. Default: link up / no link. */
    status?: (shift: NocShift, healthy: boolean, revealed: boolean) => string;
    /** A short tag on the link once revealed, e.g. "VLAN 20". Default: the port name. */
    tag?: (shift: NocShift) => string;
  };
  /** The picture at the top of the intro. */
  cover?: { image: string; alt: string };
  /** The ending: final picture, thank-you lines. */
  ending?: { image: string; alt: string; title: string; lines: { from: string; text: string }[] };
  company: string;
  /** Shift clock at the start, in minutes after midnight, and the day shown. */
  clockStart: number;
  day: string;
  /** Simulated seconds per real second. */
  speed: number;
  lab: LabSpec;
  people: Record<string, Person>;
  sites: { id: string; name: string; devices: string[] }[];
  /** Devices the console offers. */
  consoleDevices: string[];
  /** The student's own PC (the NOC workstation): its Terminal, and where SSH and Python start from. */
  workstation: string;
  /** Each managed device's management address, for SSH sessions and Python. */
  management: Record<string, string>;
  /** Devices also reachable through the out-of-band console server, whatever the network's state. */
  oob: string[];
  /** SSH login for the managed devices (the student finds it in the team vault). */
  login: { user: string; password: string };
  /** The out-of-band console server and its own login. */
  oobServer: { address: string; user: string; password: string };
  /** The team password manager: what the student has been given access to. */
  vault: { name: string; url: string; user: string; secret: string; note: string }[];
  /** The team wiki's NOC runbook: sections of plain text lines. */
  runbook: { title: string; lines: string[] }[];
  /** Files in the code editor's workspace. */
  files: { name: string; content: string }[];
  /** Internal websites: shown in the browser's bookmarks. */
  domain: string;
  /** DHCP clients switched on when the shift starts. */
  poweredOn: string[];
  monitors: Monitor[];
  incidents: Incident[];
  events: ShiftEvent[];
  actions: Record<string, (lab: Lab, shift: NocShift) => void>;
  causes: Cause[];
  changes: Change[];
  escalations: { id: Escalation; label: string; who: string }[];
  /** Replies when an escalation target has nothing to do with the incident. */
  noHelp: Record<Escalation, string>;
  intro: { story: string[]; tips: string[] };
  /** Message sent when the last incident is closed. */
  closing: Message;
  /** Seconds to acknowledge a ticket and still count as quick. */
  ackTarget: number;
}

export interface Alert {
  id: number;
  monitor: string;
  ticket: number;
  openedAt: number;
  clearedAt: number | null;
}

export interface Ticket {
  id: number;
  /** An incident id, or "unplanned:<site>" for something the scenario didn't break. */
  incident: string;
  title: string;
  site: string;
  severity: Severity;
  createdAt: number;
  ackAt: number | null;
  status: "new" | "acknowledged" | "escalated" | "resolved";
  notes: { at: number; text: string }[];
  escalations: { at: number; to: Escalation }[];
  cause: string | null;
  resolution: string | null;
  resolvedAt: number | null;
}

export interface ChatMessage extends Message {
  at: number;
}

export interface ShiftState {
  time: number;
  fired: string[];
  powered: string[];
  flags: string[];
  alerts: Alert[];
  tickets: Ticket[];
  messages: ChatMessage[];
  pending: { at: number; action: string; message?: Message }[];
  linksDown: [string, string][];
  /** When each flag was first set (guide steps, what the student has opened). */
  flagAt?: Record<string, number>;
  /** Coach lines shown so far, newest last. */
  coach?: { id: string; from: string; text: string; kind: "joke" | "catch"; at: number }[];
  /** How long each device's command history was when each guide step finished. */
  histMark?: Record<string, Record<string, number>>;
  handover?: string | null;
  ended: boolean;
  complete: boolean;
}

export interface SavedShift {
  version: 1;
  state: ShiftState;
  snapshot: LabSnapshot;
}

const SEVERITY_RANK: Record<Severity, number> = { critical: 0, major: 1, minor: 2, info: 3 };

export class NocShift {
  readonly scenario: ShiftScenario;
  readonly lab: Lab;
  state: ShiftState;
  private listeners = new Set<() => void>();
  private lastPoll = -Infinity;
  private lastRetry = 0;
  version = 0;

  constructor(scenario: ShiftScenario, saved?: SavedShift | null) {
    this.scenario = scenario;
    if (saved?.version === 1) {
      this.lab = Lab.fromSnapshot(scenario.lab, saved.snapshot);
      this.state = saved.state;
      for (const [device, iface] of this.state.linksDown) this.lab.setLinkDown(device, iface, true);
    } else {
      this.lab = new Lab(scenario.lab);
      this.state = {
        time: 0,
        fired: [],
        powered: [...scenario.poweredOn],
        flags: [],
        alerts: [],
        tickets: [],
        messages: [],
        pending: [],
        linksDown: [],
        coach: [],
        ended: false,
        complete: false,
      };
      for (const id of scenario.poweredOn) this.lease(id);
      // A console you've just connected to, not a lab that was "preconfigured for you".
      for (const dev of Object.values(this.lab.devices)) if (dev.ios) dev.screen = ["", `${dev.ios.cfg.hostname} con0 is now available`, "", "Press RETURN to get started.", ""];
    }
    // Progress saved by an older version of this shift (before it had story cards and coach lines,
    // or from before the engine knew about them): carry on from where it was, without replaying
    // what already happened.
    const storyless = !!this.scenario.story?.length && !saved?.state?.flags?.some((flag) => flag.startsWith("story:"));
    if (saved?.version === 1 && (saved.state.coach === undefined || storyless)) this.migrate();
    this.lab.subscribe(() => this.changed());
    // Python's ConnectHandler (and the SSH client) can only reach what the workstation can reach.
    this.lab.managementReach = (_deviceId, host) => this.reaches(scenario.workstation, /^\d+\.\d+\.\d+\.\d+$/.test(host) ? host : scenario.management[_deviceId] ?? host);
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private changed() {
    this.version++;
    for (const listener of this.listeners) listener();
  }

  save(): SavedShift {
    return { version: 1, state: this.state, snapshot: this.lab.snapshot() };
  }

  /* ---------- clock ---------- */

  /** Shift time as "Fri 19:42". */
  clock(time = this.state.time) {
    const minutes = this.scenario.clockStart + Math.floor((time * this.scenario.speed) / 60);
    const hours = Math.floor(minutes / 60) % 24;
    return `${this.scenario.day} ${String(hours).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  }

  /** Move the shift on by `seconds` of real time. */
  advance(seconds: number) {
    if (this.state.ended) return;
    this.state.time += seconds;
    this.runDue();
    // DHCP clients without an address keep asking, like Windows does.
    if (this.state.time - this.lastRetry >= 12) {
      this.lastRetry = this.state.time;
      for (const id of this.state.powered) {
        const pc = this.lab.devices[id]?.pc;
        if (pc?.dhcp && (!pc.ip || pc.ip.startsWith("169.254."))) this.lease(id);
      }
    }
    if (this.state.time - this.lastPoll >= 2) this.poll();
    this.guideStep();
    this.updateCoach();
    this.changed();
  }

  /** The next event that is waiting on the clock (not on a ticket), if nothing is open. */
  nextEventAt(): number | null {
    let next: number | null = null;
    for (const event of this.scenario.events) {
      if (this.state.fired.includes(event.id)) continue;
      const due = this.dueAt(event);
      if (due !== null && (next === null || due < next)) next = due;
    }
    for (const item of this.state.pending) if (next === null || item.at < next) next = item.at;
    return next;
  }

  /** "Forty minutes later": move the clock on at once (from a scenario action). Nothing runs in between. */
  jump(seconds: number) {
    this.state.time += seconds;
  }

  /** Quiet moments: jump to just before the next thing that happens. */
  skipAhead() {
    const next = this.nextEventAt();
    if (next === null || next <= this.state.time) return;
    this.advance(next - this.state.time);
  }

  private dueAt(event: ShiftEvent): number | null {
    if (event.afterFlag) {
      const at = this.state.flagAt?.[event.afterFlag];
      return at === undefined ? null : Math.max(event.at, at + (event.delay ?? 0));
    }
    if (!event.after) return event.at;
    const ticket = this.ticketFor(event.after);
    if (!ticket?.resolvedAt) return null;
    return Math.max(event.at, ticket.resolvedAt + (event.delay ?? 0));
  }

  private runDue() {
    for (const event of this.scenario.events) {
      if (this.state.fired.includes(event.id)) continue;
      const due = this.dueAt(event);
      if (due === null || due > this.state.time) continue;
      this.state.fired.push(event.id);
      if (event.unless?.(this)) continue;
      for (const message of event.messages ?? []) this.say(message);
      for (const action of event.actions ?? []) this.scenario.actions[action]?.(this.lab, this);
      for (const incident of event.starts ?? []) this.state.flags.push(`open:${incident}`);
      this.poll();
    }
    const due = this.state.pending.filter((item) => item.at <= this.state.time);
    if (due.length) {
      this.state.pending = this.state.pending.filter((item) => item.at > this.state.time);
      for (const item of due) {
        this.scenario.actions[item.action]?.(this.lab, this);
        if (item.message) this.say(item.message);
      }
      this.poll();
    }
    if (!this.state.complete && this.scenario.events.every((event) => this.state.fired.includes(event.id)) && this.state.tickets.every((ticket) => ticket.status === "resolved")) {
      this.state.complete = true;
      this.say(this.scenario.closing);
    }
  }

  /* ---------- helpers for scenario actions ---------- */

  say(message: Message) {
    this.state.messages.push({ ...message, at: this.state.time });
  }

  flag(name: string) {
    if (this.state.flags.includes(name)) return false;
    this.state.flags.push(name);
    this.state.flagAt = { ...this.state.flagAt, [name]: this.state.time };
    return true;
  }

  /** Something the student did on the desktop: opened an app or a page, logged in somewhere. */
  mark(name: string) {
    if (!this.flag(name)) return;
    this.guideStep();
    this.updateCoach();
    this.changed();
  }

  /** Has the student done something starting with this, e.g. seen("url:wiki.")? */
  seen(prefix: string) {
    return this.state.flags.some((flag) => flag.startsWith(prefix));
  }

  /** Has this command been typed on the device (in any abbreviation the pattern allows)? */
  ran(device: string, pattern: RegExp) {
    return !!this.lab.devices[device]?.ios?.session.history.some((line) => pattern.test(line.trim()));
  }

  /** The guide step the student is on, or null when there is no guide or it's finished. */
  guideStep(): GuideStep | null {
    const steps = this.scenario.guide ?? [];
    // Steps are finished in order, so a finished step after this one means this step was added
    // to the shift later than the save was made: count it as done rather than rewinding.
    const lastDone = steps.reduce((last, step, index) => (this.hasFlag(`guide:${step.id}`) ? index : last), -1);
    for (const [index, step] of steps.entries()) {
      if (this.hasFlag(`guide:${step.id}`)) continue;
      if (index < lastDone) {
        this.flag(`guide:${step.id}`);
        this.flag(`added-later:${step.id}`);
        continue;
      }
      if (step.done(this)) {
        this.flag(`guide:${step.id}`);
        this.state.histMark = { ...this.state.histMark, [step.id]: this.histories() };
        continue;
      }
      return step;
    }
    return null;
  }

  private migrate() {
    this.state.coach = [];
    this.guideStep();
    for (const beat of this.scenario.story ?? []) if (beat.when(this)) this.flag(`story:${beat.id}`);
    for (const line of this.scenario.coach ?? []) if (line.when(this)) this.flag(`coach:${line.id}`);
  }

  private histories() {
    return Object.fromEntries(Object.values(this.lab.devices).flatMap((device) => (device.ios ? [[device.id, device.ios.session.history.length]] : [])));
  }

  /** Was this command typed on the device after a guide step finished? */
  ranAfter(stepId: string, device: string, pattern: RegExp) {
    // Saves from before histMark existed: the step is done, so count the whole history.
    const from = this.state.histMark?.[stepId]?.[device] ?? (this.hasFlag(`guide:${stepId}`) ? 0 : undefined);
    if (from === undefined) return false;
    return !!this.lab.devices[device]?.ios?.session.history.slice(from).some((line) => pattern.test(line.trim()));
  }

  /** A quick-check answer. The right one finishes the step; any answer returns its explanation. */
  answer(stepId: string, optionId: string) {
    const option = this.scenario.guide?.find((step) => step.id === stepId)?.quiz?.options.find((item) => item.id === optionId);
    if (!option) return null;
    this.flag(`quiz:${stepId}:${optionId}`);
    if (option.right) this.flag(`quiz:${stepId}`);
    this.guideStep();
    this.changed();
    return option;
  }

  /** Skip an optional step. */
  skipStep(stepId: string) {
    const step = this.scenario.guide?.find((item) => item.id === stepId);
    if (!step?.optional) return;
    this.flag(`guide:${step.id}`);
    this.flag(`skipped:${step.id}`);
    this.guideStep();
    this.changed();
  }

  /** The next story card waiting to be shown, if any. */
  pendingStory(): StoryBeat | null {
    return this.scenario.story?.find((beat) => !this.hasFlag(`story:${beat.id}`) && beat.when(this)) ?? null;
  }

  private updateCoach() {
    for (const line of this.scenario.coach ?? []) {
      if (this.hasFlag(`coach:${line.id}`) || !line.when(this)) continue;
      this.flag(`coach:${line.id}`);
      this.state.coach = [...(this.state.coach ?? []), { id: line.id, from: line.from ?? "marcus", text: line.text, kind: line.kind ?? "joke", at: this.state.time }];
    }
  }

  guideIndex(step: GuideStep) {
    return (this.scenario.guide ?? []).indexOf(step);
  }

  hasFlag(name: string) {
    return this.state.flags.includes(name);
  }

  powerOn(id: string) {
    if (!this.state.powered.includes(id)) this.state.powered.push(id);
    this.lease(id);
  }

  cut(device: string, iface: string, down: boolean) {
    this.state.linksDown = this.state.linksDown.filter(([d, i]) => !(d === device && i === iface));
    if (down) this.state.linksDown.push([device, iface]);
    this.lab.setLinkDown(device, iface, down);
  }

  /** Configuration someone else pushes (a change window), without touching the device's console. */
  push(device: string, lines: string[]) {
    this.lab.applyConfig(device, lines);
  }

  private lease(id: string) {
    const dev = this.lab.devices[id];
    if (dev?.pc?.dhcp) applyLease(this.lab, dev);
  }

  /* ---------- monitoring ---------- */

  /** Can `from` ping `ip` right now? Run on a copy so the student's devices aren't touched. */
  reaches(from: string, ip: string) {
    const copy = sandbox(this.lab);
    return !!copy.devices[from] && ping(copy, copy.devices[from], ip).ok;
  }

  /** Can `from` open a TCP connection to ip:port right now (the "synthetic transaction")? */
  tcp(from: string, ip: string, port: number) {
    const copy = sandbox(this.lab);
    return !!copy.devices[from] && connect(copy, copy.devices[from], ip, "tcp", port).ok;
  }

  isOpen(incident: string) {
    return this.hasFlag(`open:${incident}`) && this.ticketFor(incident)?.status !== "resolved";
  }

  /** Poll every monitor, opening and clearing alerts and opening tickets. */
  poll() {
    this.lastPoll = this.state.time;
    for (const monitor of this.scenario.monitors) {
      const failing = monitor.failing(this.lab, this);
      const open = this.state.alerts.find((alert) => alert.monitor === monitor.id && alert.clearedAt === null);
      if (failing && !open) this.raise(monitor);
      if (!failing && open) open.clearedAt = this.state.time;
    }
  }

  private raise(monitor: Monitor) {
    // The alert belongs to an open incident that owns it, or it is something unplanned.
    const incident = this.scenario.incidents.find((item) => item.owns.includes(monitor.id) && this.isOpen(item.id));
    // Unplanned alerts at one site share a ticket: usually one mistake breaks several things.
    const key = incident ? incident.id : `unplanned:${monitor.site}`;
    let ticket = this.state.tickets.find((item) => item.incident === key && item.status !== "resolved");
    if (!ticket) {
      ticket = {
        id: 4100 + this.state.tickets.length + 1,
        incident: key,
        title: `${monitor.source}: ${monitor.message}`,
        site: monitor.site,
        severity: monitor.severity,
        createdAt: this.state.time,
        ackAt: null,
        status: "new",
        notes: [],
        escalations: [],
        cause: null,
        resolution: null,
        resolvedAt: null,
      };
      this.state.tickets.push(ticket);
    } else if (SEVERITY_RANK[monitor.severity] < SEVERITY_RANK[ticket.severity]) {
      ticket.severity = monitor.severity;
    }
    this.state.alerts.push({ id: this.state.alerts.length + 1, monitor: monitor.id, ticket: ticket.id, openedAt: this.state.time, clearedAt: null });
  }

  monitor(id: string) {
    return this.scenario.monitors.find((item) => item.id === id)!;
  }

  ticketFor(incident: string) {
    return this.state.tickets.find((ticket) => ticket.incident === incident);
  }

  ticket(id: number) {
    return this.state.tickets.find((ticket) => ticket.id === id);
  }

  alertsFor(ticket: Ticket) {
    return this.state.alerts.filter((alert) => alert.ticket === ticket.id);
  }

  incidentOf(ticket: Ticket) {
    return this.scenario.incidents.find((item) => item.id === ticket.incident) ?? null;
  }

  /* ---------- the student's ticket work ---------- */

  acknowledge(id: number) {
    const ticket = this.ticket(id);
    if (!ticket || ticket.ackAt !== null) return;
    ticket.ackAt = this.state.time;
    if (ticket.status === "new") ticket.status = "acknowledged";
    this.changed();
  }

  note(id: number, text: string) {
    const ticket = this.ticket(id);
    if (!ticket || !text.trim()) return;
    if (ticket.ackAt === null) this.acknowledge(id);
    ticket.notes.push({ at: this.state.time, text: text.trim() });
    this.changed();
  }

  escalate(id: number, to: Escalation) {
    const ticket = this.ticket(id);
    if (!ticket || ticket.status === "resolved") return;
    if (ticket.ackAt === null) this.acknowledge(id);
    ticket.escalations.push({ at: this.state.time, to });
    ticket.status = "escalated";
    const incident = this.incidentOf(ticket);
    const who = this.scenario.escalations.find((item) => item.id === to)!.who;
    const reply = incident?.replies?.[to] ?? this.scenario.noHelp[to];
    this.state.messages.push({ from: who, text: reply, subject: `Re: Ticket #${ticket.id}: ${ticket.title}`, at: this.state.time + 1 });
    if (incident?.repair && incident.escalateTo === to && !this.state.pending.some((item) => item.action === incident.repair!.action)) {
      this.state.pending.push({ at: this.state.time + incident.repair.after, action: incident.repair.action, message: incident.repair.message });
    }
    this.changed();
  }

  /** Close a ticket. Returns an error to show, or null when it closed. */
  resolve(id: number, cause: string, resolution: string): string | null {
    const ticket = this.ticket(id);
    if (!ticket || ticket.status === "resolved") return "This ticket is already closed.";
    this.poll();
    const active = this.alertsFor(ticket).filter((alert) => alert.clearedAt === null);
    if (active.length && cause !== "noise") {
      return `Monitoring still shows ${active.length === 1 ? "an active alert" : `${active.length} active alerts`} for this ticket. Fix the problem (or escalate it), wait for the alert to clear, then close it.`;
    }
    if (!cause) return "Choose the root cause.";
    if (resolution.trim().length < 15) return "Write a short resolution note: what was wrong and what fixed it.";
    if (ticket.ackAt === null) ticket.ackAt = this.state.time;
    // An informational alert that is still "active" is closed along with its ticket.
    for (const alert of active) alert.clearedAt = this.state.time;
    ticket.cause = cause;
    ticket.resolution = resolution.trim();
    ticket.resolvedAt = this.state.time;
    ticket.status = "resolved";
    this.runDue();
    this.changed();
    return null;
  }

  /** The end-of-shift handover. It ends the shift. */
  submitHandover(text: string) {
    this.state.handover = text.trim();
    this.end();
  }

  end() {
    this.state.ended = true;
    this.poll();
    this.changed();
  }

  /* ---------- the debrief ---------- */

  report() {
    return this.state.tickets.map((ticket) => {
      const incident = this.incidentOf(ticket);
      const notes = [...ticket.notes.map((note) => note.text), ticket.resolution ?? ""].join(" ");
      const quick = ticket.ackAt !== null && ticket.ackAt - ticket.createdAt <= this.scenario.ackTarget;
      const rightCause = incident ? ticket.cause === incident.cause : ticket.cause === "self";
      const resolved = ticket.status === "resolved";
      const escalatedRight = incident?.escalateTo ? ticket.escalations.some((item) => item.to === incident.escalateTo) : true;
      const askedForHelp = ticket.escalations.some((item) => item.to === "oncall") && incident?.escalateTo !== "oncall";
      const documented = notes.trim().length >= 40;
      const checks = [
        {
          // The early, untimed nights only check that it was acknowledged at all.
          label: this.scenario.ackTarget >= 600 ? "Acknowledged it" : `Acknowledged within ${Math.round((this.scenario.ackTarget * this.scenario.speed) / 60)} minutes`,
          ok: quick,
        },
        { label: "Right root cause", ok: rightCause && resolved },
        { label: incident?.escalateTo === "carrier" ? "Escalated to the carrier" : "Fixed and closed", ok: resolved && escalatedRight },
        { label: "Clear notes for the next shift", ok: documented },
      ];
      return { ticket, incident, checks, askedForHelp, score: checks.filter((check) => check.ok).length };
    });
  }
}
