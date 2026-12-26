import "server-only";
import { prisma } from "@/lib/prisma";

/**
 * Settings edited in Admin → Settings and stored in the database. Values in
 * .env (APP_URL, SMTP_HOST, …) are only used when the setting has never been
 * saved in the admin area.
 */

export type EmailSettings = {
  siteUrl: string;
  host: string;
  port: number;
  user: string;
  password: string;
  fromName: string;
  fromAddress: string;
};

const KEYS = {
  siteUrl: "site.url",
  host: "mail.host",
  port: "mail.port",
  user: "mail.user",
  password: "mail.password",
  fromName: "mail.fromName",
  fromAddress: "mail.fromAddress",
} as const;

/** "PassPath <no-reply@example.com>" -> name and address. */
function splitFrom(from: string) {
  const match = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  return match ? { name: match[1].trim(), address: match[2].trim() } : { name: "", address: from.trim() };
}

export async function getEmailSettings(): Promise<EmailSettings> {
  const rows = await prisma.siteSetting.findMany({ where: { key: { in: Object.values(KEYS) } } });
  const saved = new Map(rows.map((row) => [row.key, row.value]));
  const pick = (key: keyof typeof KEYS, fallback: string) => (saved.has(KEYS[key]) ? saved.get(KEYS[key])! : fallback);
  const envFrom = splitFrom(process.env.MAIL_FROM ?? "");
  return {
    siteUrl: pick("siteUrl", process.env.APP_URL ?? "").replace(/\/+$/, ""),
    host: pick("host", process.env.SMTP_HOST ?? ""),
    port: Number(pick("port", process.env.SMTP_PORT ?? "587")) || 587,
    user: pick("user", process.env.SMTP_USER ?? ""),
    password: pick("password", process.env.SMTP_PASS ?? ""),
    // A sender name saved under an earlier site name follows the new name.
    fromName: pick("fromName", envFrom.name || "PassPath").replace(/^(CERTPATH|Packetwise)$/, "PassPath"),
    fromAddress: pick("fromAddress", envFrom.address),
  };
}

export async function saveEmailSettings(values: Omit<EmailSettings, "password"> & { password?: string }) {
  const entries: [string, string][] = [
    [KEYS.siteUrl, values.siteUrl],
    [KEYS.host, values.host],
    [KEYS.port, String(values.port)],
    [KEYS.user, values.user],
    [KEYS.fromName, values.fromName],
    [KEYS.fromAddress, values.fromAddress],
  ];
  // The password is only changed when a new one is typed in.
  if (values.password !== undefined) entries.push([KEYS.password, values.password]);
  await prisma.$transaction(
    entries.map(([key, value]) => prisma.siteSetting.upsert({ where: { key }, create: { key, value }, update: { value } }))
  );
}

/** Where new sign-up alerts go (Admin → Settings → Sign-up alerts). Empty = no alerts. */
const SIGNUP_ALERT_KEY = "notify.signupTo";

export async function getSignupAlertTo() {
  const row = await prisma.siteSetting.findUnique({ where: { key: SIGNUP_ALERT_KEY } });
  return row?.value ?? "";
}

export async function saveSignupAlertTo(value: string) {
  await prisma.siteSetting.upsert({ where: { key: SIGNUP_ALERT_KEY }, create: { key: SIGNUP_ALERT_KEY, value }, update: { value } });
}
