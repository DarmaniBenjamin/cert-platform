import "server-only";
import { io } from "next/cache";
import { prisma } from "@/lib/prisma";

/**
 * Google reCAPTCHA v2 ("I'm not a robot" checkbox), set up in Admin → Settings.
 * Keys come from https://www.google.com/recaptcha/admin (type: Challenge v2,
 * "I'm not a robot" Checkbox) with the site's domain added.
 */

export const CAPTCHA_FORMS = [
  { id: "register", label: "Sign-up" },
  { id: "login", label: "Student log in" },
  { id: "forgot", label: "Forgot password" },
  { id: "contact", label: "Contact form" },
  { id: "admin", label: "Admin sign-in" },
] as const;

export type CaptchaForm = (typeof CAPTCHA_FORMS)[number]["id"];

export type CaptchaSettings = { enabled: boolean; siteKey: string; secretKey: string; forms: CaptchaForm[] };

const KEYS = { enabled: "captcha.enabled", siteKey: "captcha.siteKey", secretKey: "captcha.secretKey", forms: "captcha.forms" } as const;
const DEFAULT_FORMS: CaptchaForm[] = ["register", "forgot", "contact"];
const KEY_PATTERN = /^[A-Za-z0-9_-]{20,100}$/;

export function captchaKeyLooksRight(key: string) {
  return KEY_PATTERN.test(key);
}

export async function getCaptchaSettings(): Promise<CaptchaSettings> {
  const rows = await prisma.siteSetting.findMany({ where: { key: { in: Object.values(KEYS) } } });
  const saved = new Map(rows.map((row) => [row.key, row.value]));
  const known = new Set<string>(CAPTCHA_FORMS.map((form) => form.id));
  const forms = saved.has(KEYS.forms)
    ? (saved.get(KEYS.forms)!.split(",").filter((id) => known.has(id)) as CaptchaForm[])
    : DEFAULT_FORMS;
  return {
    enabled: saved.get(KEYS.enabled) === "true",
    siteKey: saved.get(KEYS.siteKey) ?? "",
    secretKey: saved.get(KEYS.secretKey) ?? "",
    forms,
  };
}

export async function saveCaptchaSettings(values: { enabled: boolean; siteKey: string; secretKey?: string; forms: CaptchaForm[] }) {
  const entries: [string, string][] = [
    [KEYS.enabled, values.enabled ? "true" : "false"],
    [KEYS.siteKey, values.siteKey],
    [KEYS.forms, values.forms.join(",")],
  ];
  // The secret key is only changed when a new one is typed in.
  if (values.secretKey !== undefined) entries.push([KEYS.secretKey, values.secretKey]);
  await prisma.$transaction(
    entries.map(([key, value]) => prisma.siteSetting.upsert({ where: { key }, create: { key, value }, update: { value } }))
  );
}

/** The public site key when this form shows the checkbox, otherwise null. */
export async function captchaFor(form: CaptchaForm): Promise<string | null> {
  // Read per request (Prisma reads the clock), never baked in at build time.
  await io();
  const settings = await getCaptchaSettings();
  return settings.enabled && settings.siteKey && settings.secretKey && settings.forms.includes(form) ? settings.siteKey : null;
}

/** Ask Google whether a checkbox answer is real. */
export async function checkToken(secretKey: string, token: string, ip?: string): Promise<"ok" | "bad" | "unreachable"> {
  if (!token || token.length > 4000) return "bad";
  const body = new URLSearchParams({ secret: secretKey, response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);
  try {
    const response = await fetch(process.env.RECAPTCHA_VERIFY_URL || "https://www.google.com/recaptcha/api/siteverify", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(10_000),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) return "unreachable";
    if (!data.success && Array.isArray(data["error-codes"]) && data["error-codes"].includes("invalid-input-secret")) {
      console.error("reCAPTCHA: Google says the secret key is wrong. Check Admin → Settings → reCAPTCHA.");
    }
    return data.success ? "ok" : "bad";
  } catch (err) {
    console.error("reCAPTCHA: couldn't reach Google:", err instanceof Error ? err.message : err);
    return "unreachable";
  }
}

/**
 * Check the checkbox for a form. Returns an error message to show, or null when
 * the request may go ahead. If Google can't be reached the request is let
 * through (and logged), so an outage at Google never locks everyone out.
 */
export async function captchaError(form: CaptchaForm, token: unknown, ip?: string): Promise<string | null> {
  const settings = await getCaptchaSettings();
  if (!settings.enabled || !settings.siteKey || !settings.secretKey || !settings.forms.includes(form)) return null;
  if (typeof token !== "string" || !token) return "Tick the “I'm not a robot” box first.";
  const result = await checkToken(settings.secretKey, token, ip);
  return result === "bad" ? "The “I'm not a robot” check expired or didn't pass. Tick the box again." : null;
}
