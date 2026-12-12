import { readFileSync, statfsSync } from "node:fs";
import os from "node:os";

/**
 * The server's health: memory, swap, disk, CPU load and uptime, read from Linux itself. Used by
 * the admin overview and by the lab service's alert emails, so both judge the server the same way.
 */

export type SystemStats = {
  cpus: number;
  load1: number;
  load5: number;
  memTotalMb: number;
  memAvailableMb: number;
  swapTotalMb: number;
  swapUsedMb: number;
  diskTotalGb: number;
  diskUsedGb: number;
  uptimeHours: number;
};

/** How full each resource is, as a percentage, and what to do about it. */
export type Health = {
  memoryPercent: number;
  swapPercent: number;
  diskPercent: number;
  loadPercent: number;
  level: "ok" | "watch" | "upgrade";
  problems: string[];
};

function meminfo() {
  try {
    const text = readFileSync("/proc/meminfo", "utf8");
    const kb = (key: string) => Number(text.match(new RegExp(`^${key}:\\s+(\\d+)`, "m"))?.[1] ?? 0);
    return { total: kb("MemTotal"), available: kb("MemAvailable"), swapTotal: kb("SwapTotal"), swapFree: kb("SwapFree") };
  } catch {
    // Not Linux (a developer's laptop): fall back to Node's view, without swap.
    return { total: os.totalmem() / 1024, available: os.freemem() / 1024, swapTotal: 0, swapFree: 0 };
  }
}

export function readSystemStats(): SystemStats {
  const mem = meminfo();
  let diskTotalGb = 0;
  let diskUsedGb = 0;
  try {
    const disk = statfsSync("/");
    diskTotalGb = (disk.blocks * disk.bsize) / 1024 ** 3;
    diskUsedGb = ((disk.blocks - disk.bfree) * disk.bsize) / 1024 ** 3;
  } catch {
    /* unknown */
  }
  const [load1, load5] = os.loadavg();
  return {
    cpus: os.cpus().length || 1,
    load1,
    load5,
    memTotalMb: mem.total / 1024,
    memAvailableMb: mem.available / 1024,
    swapTotalMb: mem.swapTotal / 1024,
    swapUsedMb: (mem.swapTotal - mem.swapFree) / 1024,
    diskTotalGb,
    diskUsedGb,
    uptimeHours: os.uptime() / 3600,
  };
}

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** Thresholds: "watch" means keep an eye on it, "upgrade" means students will feel it soon. */
export function judge(stats: SystemStats, labs?: { running: number; max: number; turnedAway24h: number } | null): Health {
  const memoryPercent = percent(stats.memTotalMb - stats.memAvailableMb, stats.memTotalMb);
  const swapPercent = percent(stats.swapUsedMb, stats.swapTotalMb);
  const diskPercent = percent(stats.diskUsedGb, stats.diskTotalGb);
  const loadPercent = percent(stats.load5, stats.cpus);
  const problems: string[] = [];
  let level: Health["level"] = "ok";
  const raise = (to: Health["level"], problem: string) => {
    problems.push(problem);
    if (to === "upgrade" || level === "ok") level = to;
  };
  if (memoryPercent >= 90) raise("upgrade", `Memory is ${memoryPercent}% used`);
  else if (memoryPercent >= 80) raise("watch", `Memory is ${memoryPercent}% used`);
  if (swapPercent >= 50) raise("upgrade", `Swap is ${swapPercent}% used, so the server is short of memory`);
  if (diskPercent >= 90) raise("upgrade", `The disk is ${diskPercent}% full`);
  else if (diskPercent >= 80) raise("watch", `The disk is ${diskPercent}% full`);
  if (loadPercent >= 150) raise("upgrade", `The CPU is overloaded (load ${stats.load5.toFixed(2)} on ${stats.cpus} core${stats.cpus === 1 ? "" : "s"})`);
  else if (loadPercent >= 90) raise("watch", `The CPU is busy (load ${stats.load5.toFixed(2)} on ${stats.cpus} core${stats.cpus === 1 ? "" : "s"})`);
  if (labs) {
    if (labs.turnedAway24h >= 3) raise("upgrade", `${labs.turnedAway24h} students were turned away in the last 24 hours because every remote lab slot was in use`);
    else if (labs.max > 0 && labs.running >= labs.max) raise("watch", "Every remote lab slot is in use right now");
  }
  return { memoryPercent, swapPercent, diskPercent, loadPercent, level, problems };
}
