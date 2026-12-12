import "server-only";

/**
 * The website's side of remote labs: a small client for the lab service (labd/main.ts), which runs
 * on the same server and listens on 127.0.0.1. When the service isn't installed or isn't running,
 * every call returns null and the pages say remote labs are unavailable.
 */

const BASE = `http://127.0.0.1:${process.env.LABD_CONTROL_PORT || 7071}`;

export const remoteLabsConfigured = () => (process.env.LABD_SECRET ?? "").length >= 24;

export async function labd(path: string, init: RequestInit = {}): Promise<Response | null> {
  if (!remoteLabsConfigured()) return null;
  try {
    return await fetch(BASE + path, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
      headers: { ...(init.headers ?? {}), Authorization: `Bearer ${process.env.LABD_SECRET}`, "Content-Type": "application/json" },
    });
  } catch {
    return null;
  }
}

export type LabServiceStats = {
  snapshot: { stats: import("@/lib/system-stats").SystemStats; health: import("@/lib/system-stats").Health; site: "up" | "down"; checkedAt: number } | null;
  labs: { running: number; max: number; turnedAway24h: number };
  service: { rssMb: number; uptimeMinutes: number; vpn: boolean };
};

export async function labServiceStats(): Promise<LabServiceStats | null> {
  const response = await labd("/stats");
  return response?.ok ? ((await response.json()) as LabServiceStats) : null;
}
