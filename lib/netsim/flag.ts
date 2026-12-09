import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { LabSpec } from "./labs";

/**
 * Flags are an HMAC of the lab id with a server-side secret, so they never appear in the
 * browser bundle and can't be worked out from the source code.
 *
 * The secret is LAB_FLAG_SECRET from .env when it's set. Otherwise the site makes a random
 * secret the first time it needs one and keeps it in the database (SiteSetting
 * "lab.flagSecret"), so every server start uses the same one. There is no built-in default:
 * a default written in the code would let anyone who has seen the code compute every flag.
 */
const SETTING = "lab.flagSecret";
let cached: string | null = null;

async function flagSecret() {
  const fromEnv = process.env.LAB_FLAG_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  if (cached) return cached;
  const saved = await prisma.siteSetting.findUnique({ where: { key: SETTING } });
  if (saved?.value) return (cached = saved.value);
  // First use: create one. If two requests race, the first write wins and both read it back.
  await prisma.siteSetting.upsert({ where: { key: SETTING }, create: { key: SETTING, value: randomBytes(32).toString("hex") }, update: {} });
  const stored = await prisma.siteSetting.findUnique({ where: { key: SETTING } });
  return (cached = stored!.value);
}

export async function labFlag(lab: LabSpec, prefix = "PASSPATH") {
  const digest = createHmac("sha256", await flagSecret()).update(`lab:${lab.id}`).digest("hex").slice(0, 12);
  return `${prefix}{${lab.flagWord}_${digest}}`;
}

/** Flags given out under the site's earlier names (PACKETWISE{...}, CERTPATH{...}) are still accepted. */
export async function acceptedFlags(lab: LabSpec) {
  return Promise.all([labFlag(lab), labFlag(lab, "PACKETWISE"), labFlag(lab, "CERTPATH")]);
}

/** Whether `submitted` is one of this lab's flags (compared in constant time). */
export async function isLabFlag(lab: LabSpec, submitted: string) {
  const given = Buffer.from(submitted.trim());
  return (await acceptedFlags(lab)).some((flag) => {
    const expected = Buffer.from(flag);
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}
