/**
 * A "?next=" value that is safe to send someone to after they sign in: a path on this site only.
 * Anything else (another website, "//evil.example", a backslash trick) gives null.
 */
export function safeNext(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 300) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  return value;
}
