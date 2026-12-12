import { judge, readSystemStats, type Health, type SystemStats } from "@/lib/system-stats";
import { config } from "./config";
import { allLabs, turnedAwayInLastDay } from "./labs";

/**
 * Watches the server and emails the admins when something needs attention: memory, swap, disk
 * or CPU running out, students being turned away from remote labs, or the website not
 * answering. Each problem is emailed once, then again only if it's still going on six hours
 * later; a short "back to normal" email follows when it clears.
 */

const REPEAT_AFTER = 6 * 3600_000;
/** How often the server is checked (LABD_CHECK_SECONDS; every minute by default). */
const CHECK_EVERY = Math.max(1, Number(process.env.LABD_CHECK_SECONDS) || 60) * 1000;

type Alert = { key: string; subject: string; detail: string };

const active = new Map<string, { since: number; lastSent: number; subject: string }>();
/** A condition must be seen this many checks in a row before it alerts (brief spikes are normal). */
const streak = new Map<string, number>();
let siteFailures = 0;

export type Snapshot = { stats: SystemStats; health: Health; site: "up" | "down"; checkedAt: number };
let last: Snapshot | null = null;
export const lastSnapshot = () => last;

async function siteUp() {
  try {
    const response = await fetch(config.siteUrl, { signal: AbortSignal.timeout(10_000), redirect: "manual" });
    return response.status < 500;
  } catch {
    return false;
  }
}

async function admins() {
  const { prisma } = await import("@/lib/prisma");
  return (await prisma.admin.findMany({ select: { email: true } })).map((admin) => admin.email);
}

async function email(subject: string, lines: string[]) {
  try {
    const [{ sendMail }, to] = await Promise.all([import("@/lib/mail"), admins()]);
    const text = [...lines, "", `Server: ${config.publicHost}`, `Time: ${new Date().toUTCString()}`, "", "See the System health panel on the admin overview for live figures."].join("\n");
    const html = `<div style="font-family:system-ui,sans-serif;font-size:14px;line-height:1.6">${lines.map((line) => `<p style="margin:0 0 8px">${line.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`).join("")}<p style="color:#666;font-size:12px">Server: ${config.publicHost} · ${new Date().toUTCString()}</p></div>`;
    for (const address of to) await sendMail({ to: address, subject: `[PassPath] ${subject}`, text, html });
  } catch (error) {
    console.error("Alert email failed:", error instanceof Error ? error.message : error);
  }
}

function conditions(stats: SystemStats, health: Health, site: boolean): Alert[] {
  const alerts: Alert[] = [];
  const labs = { running: allLabs().length, max: config.maxLabs, turnedAway24h: turnedAwayInLastDay() };
  if (!site) alerts.push({ key: "site", subject: "The website isn't responding", detail: `${config.siteUrl} hasn't answered for about ${Math.max(1, Math.round((siteFailures * CHECK_EVERY) / 60_000))} minute${Math.round((siteFailures * CHECK_EVERY) / 60_000) > 1 ? "s" : ""}. Check it with: journalctl -u certpath -n 50` });
  if (health.memoryPercent >= 90) alerts.push({ key: "memory", subject: "Memory is almost full", detail: `Memory is ${health.memoryPercent}% used (${Math.round(stats.memAvailableMb)} MB free of ${Math.round(stats.memTotalMb)} MB).` });
  if (health.swapPercent >= 50) alerts.push({ key: "swap", subject: "The server is short of memory", detail: `Swap is ${health.swapPercent}% used, which slows everything down.` });
  if (health.diskPercent >= 90) alerts.push({ key: "disk", subject: "The disk is almost full", detail: `The disk is ${health.diskPercent}% full (${stats.diskUsedGb.toFixed(1)} of ${stats.diskTotalGb.toFixed(1)} GB).` });
  if (health.loadPercent >= 150) alerts.push({ key: "cpu", subject: "The CPU is overloaded", detail: `The 5-minute load is ${stats.load5.toFixed(2)} on ${stats.cpus} CPU core${stats.cpus === 1 ? "" : "s"}.` });
  if (labs.turnedAway24h >= 3) alerts.push({ key: "labs", subject: "Students are being turned away from remote labs", detail: `${labs.turnedAway24h} students couldn't start a remote lab in the last 24 hours because all ${labs.max} slots were busy.` });
  return alerts;
}

const ADVICE: Record<string, string> = {
  memory: "If this keeps happening, it's time to upgrade the Linode plan (or move the remote labs to a second small Linode), or lower LABD_MAX_LABS.",
  swap: "Upgrade to a plan with more memory, or lower LABD_MAX_LABS.",
  disk: "Free space (old backups, logs) or upgrade to a plan with a bigger disk.",
  cpu: "If it lasts, upgrade to a plan with more CPU cores.",
  labs: "Demand is higher than this server's lab slots: upgrade the plan and raise LABD_MAX_LABS, or add a second Linode for labs.",
  site: "The lab service will email again when the site is back.",
};

async function check() {
  const stats = readSystemStats();
  const labs = { running: allLabs().length, max: config.maxLabs, turnedAway24h: turnedAwayInLastDay() };
  const health = judge(stats, labs);
  const up = await siteUp();
  siteFailures = up ? 0 : siteFailures + 1;
  last = { stats, health, site: up ? "up" : "down", checkedAt: Date.now() };

  const now = Date.now();
  const current = conditions(stats, health, up || siteFailures < 3);
  const seen = new Set(current.map((alert) => alert.key));
  for (const key of streak.keys()) if (!seen.has(key)) streak.delete(key);

  for (const alert of current) {
    const count = (streak.get(alert.key) ?? 0) + 1;
    streak.set(alert.key, count);
    // Memory, CPU and swap must last 5 minutes; disk, labs and the site alert straight away.
    if (["memory", "cpu", "swap"].includes(alert.key) && count < 5) continue;
    const state = active.get(alert.key);
    if (!state || now - state.lastSent > REPEAT_AFTER) {
      active.set(alert.key, { since: state?.since ?? now, lastSent: now, subject: alert.subject });
      await email(alert.subject, [alert.detail, ADVICE[alert.key] ?? ""]);
    }
  }
  for (const [key, state] of [...active]) {
    if (seen.has(key)) continue;
    active.delete(key);
    const minutes = Math.round((now - state.since) / 60_000);
    await email(`Resolved: ${state.subject.toLowerCase()}`, [minutes < 1 ? "This is back to normal after less than a minute." : `This is back to normal after about ${minutes} minute${minutes === 1 ? "" : "s"}.`]);
  }
}

export function startMonitor() {
  const run = () => void check().catch((error) => console.error("Monitor check failed:", error));
  setTimeout(run, 5_000);
  setInterval(run, CHECK_EVERY).unref();
}
