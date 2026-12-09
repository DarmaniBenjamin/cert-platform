import "server-only";

/**
 * Simple in-memory attempt counter for sign-in, registration and email
 * requests. It is per server process: right for one app server (a single
 * Linode, for example). Restarting the app clears it.
 */

export type Rule = { key: string; limit: number; windowMs: number };

const hits = new Map<string, { count: number; until: number }>();

function prune(now: number) {
  if (hits.size < 5000) return;
  for (const [key, entry] of hits) if (entry.until <= now) hits.delete(key);
}

/** True when any rule has reached its limit inside its time window. */
export function isLimited(rules: Rule[]) {
  const now = Date.now();
  return rules.some(({ key, limit }) => {
    const entry = hits.get(key);
    return !!entry && entry.until > now && entry.count >= limit;
  });
}

/** Count one attempt against every rule. */
export function countAttempt(rules: Rule[]) {
  const now = Date.now();
  prune(now);
  for (const { key, windowMs } of rules) {
    const entry = hits.get(key);
    if (!entry || entry.until <= now) hits.set(key, { count: 1, until: now + windowMs });
    else entry.count += 1;
  }
}

export function clearAttempts(keys: string[]) {
  for (const key of keys) hits.delete(key);
}

/** Minutes until the longest active block ends (at least 1). */
export function minutesLeft(rules: Rule[]) {
  const now = Date.now();
  const until = Math.max(0, ...rules.map(({ key }) => hits.get(key)?.until ?? 0));
  return Math.max(1, Math.ceil((until - now) / 60000));
}

/**
 * Count this request and say whether it goes over a limit, in one step. For endpoints
 * that are limited on every call (not only on failures):
 *
 *   if (overLimit([{ key: `verify:${who}`, limit: 30, windowMs: 60_000 }])) return 429
 */
export function overLimit(rules: Rule[]) {
  if (isLimited(rules)) return true;
  countAttempt(rules);
  return false;
}

/** The answer to send when overLimit() says no. */
export function tooManyRequests(message = "Too many requests. Wait a minute and try again.") {
  return new Response(JSON.stringify({ error: message }), {
    status: 429,
    headers: { "Content-Type": "application/json", "Retry-After": "60" },
  });
}
