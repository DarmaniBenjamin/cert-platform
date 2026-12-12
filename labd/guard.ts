/**
 * Simple protection for the public lab ports: an address with too many failed logins is blocked
 * for a while, and no address may open connections faster than a person or a script reasonably
 * would.
 */

const failures = new Map<string, number[]>();
const connections = new Map<string, number[]>();
const blockedUntil = new Map<string, number>();

const FAIL_LIMIT = 8; // failed logins
const FAIL_WINDOW = 10 * 60_000;
const BLOCK_FOR = 15 * 60_000;
const CONNECT_LIMIT = 60; // connections per minute (a script looping over devices stays well under)

function recent(map: Map<string, number[]>, key: string, windowMs: number) {
  const now = Date.now();
  const list = (map.get(key) ?? []).filter((time) => now - time < windowMs);
  map.set(key, list);
  return list;
}

export function allowConnection(ip: string) {
  const until = blockedUntil.get(ip);
  if (until && until > Date.now()) return false;
  const list = recent(connections, ip, 60_000);
  list.push(Date.now());
  return list.length <= CONNECT_LIMIT;
}

export function noteFailure(ip: string) {
  const list = recent(failures, ip, FAIL_WINDOW);
  list.push(Date.now());
  if (list.length >= FAIL_LIMIT) blockedUntil.set(ip, Date.now() + BLOCK_FOR);
}

/** Forget old entries so the maps don't grow forever. */
export function tidy() {
  const now = Date.now();
  for (const [ip, until] of blockedUntil) if (until < now) blockedUntil.delete(ip);
  for (const map of [failures, connections]) for (const key of map.keys()) if (!recent(map, key, FAIL_WINDOW).length) map.delete(key);
}
