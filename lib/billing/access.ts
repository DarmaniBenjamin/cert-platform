import "server-only";
import { cache } from "react";
import { NextResponse } from "next/server";
import type { Subscription } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getStudent } from "@/lib/student-auth";
import { getBillingSettings, type BillingSettings } from "@/lib/billing/config";
import { getSubscription } from "@/lib/billing/engine";
import { lockStateFor } from "@/lib/billing/lock";

/**
 * What a visitor may open.
 *   full:  everything (billing off, paid plan, or free access from an admin)
 *   trial: modules marked "free in trial" and the trial labs
 *   none:  course outlines only
 * At every level, a signed-in student can open all of a free course (Course.isFree).
 */
export type AccessLevel = "full" | "trial" | "none";

export type Access = {
  billingOn: boolean;
  level: AccessLevel;
  /** Signed in: free courses are open. */
  signedIn: boolean;
  /** A published free course exists (for banner wording). */
  freeCourses: boolean;
  settings: BillingSettings;
  subscription: Subscription | null;
};

// A Stripe renewal is charged a little before or after the period date; the webhook that moves the date can lag.
const STRIPE_GRACE_MS = 2 * 24 * 60 * 60 * 1000;

function levelOf(sub: Subscription | null): AccessLevel {
  if (!sub) return "none";
  const now = new Date();
  const grace = sub.provider === "stripe" && (sub.status === "active" || sub.status === "trialing") ? STRIPE_GRACE_MS : 0;
  const current = !sub.currentPeriodEnd || sub.currentPeriodEnd.getTime() + grace > now.getTime();
  if (sub.status === "free") return current ? "full" : "none";
  if (sub.status === "active") return sub.currentPeriodEnd && current ? "full" : "none";
  if (sub.status === "trialing") return sub.currentPeriodEnd && current ? "trial" : "none";
  return "none";
}

/** Access read straight from the database (getAccess below is cached for the request). */
export async function accessFor(studentId: string | null): Promise<Access> {
  const settings = await getBillingSettings();
  if (settings.mode === "off") return { billingOn: false, level: "full", signedIn: !!studentId, freeCourses: false, settings, subscription: null };
  const freeCourses = (await prisma.course.count({ where: { isPublished: true, isFree: true } })) > 0;
  if (!studentId) return { billingOn: true, level: "none", signedIn: false, freeCourses, settings, subscription: null };
  const subscription = await getSubscription(studentId);
  return { billingOn: true, level: levelOf(subscription), signedIn: true, freeCourses, settings, subscription };
}

/** Access for a student id (or a guest), once per request. */
export const getAccess = cache(accessFor);

/** Access for whoever is signed in. */
export async function currentAccess() {
  const student = await getStudent();
  return { student, access: await getAccess(student?.id ?? null) };
}

/** What access checks need to know about a module: select it with `module: { select: MODULE_ACCESS }`. */
export const MODULE_ACCESS = { freeInTrial: true, course: { select: { isFree: true } } } as const;
export type ModuleAccess = { freeInTrial: boolean; course: { isFree: boolean } };

export function canOpenModule(access: Access, module: ModuleAccess) {
  return access.level === "full" || (access.signedIn && module.course.isFree) || (access.level === "trial" && module.freeInTrial);
}

/** Labs used by the lessons of free courses: open to every signed-in student. */
async function freeCourseLabs() {
  const lessons = await prisma.lesson.findMany({
    where: { labId: { not: null }, isPublished: true, module: { course: { isPublished: true, isFree: true } } },
    select: { labId: true },
  });
  return lessons.map((lesson) => lesson.labId!);
}

/** Labs a trial student may open: the chosen trial labs plus labs inside free modules. */
async function trialLabSet(settings: BillingSettings) {
  const lessons = await prisma.lesson.findMany({
    where: { labId: { not: null }, isPublished: true, module: { freeInTrial: true, course: { isPublished: true } } },
    select: { labId: true },
  });
  return new Set([...settings.trialLabIds, ...lessons.map((lesson) => lesson.labId!)]);
}

/** "all", or the set of lab ids this visitor may open. */
export async function openLabs(access: Access): Promise<"all" | Set<string>> {
  if (access.level === "full") return "all";
  const open = access.level === "trial" ? await trialLabSet(access.settings) : new Set<string>();
  if (access.signedIn) for (const id of await freeCourseLabs()) open.add(id);
  return open;
}

export async function canUseLab(access: Access, labId: string) {
  const open = await openLabs(access);
  return open === "all" || open.has(labId);
}

/** The reply an API gives for locked content. */
export function lockedResponse(access: Access) {
  const error =
    access.level === "trial"
      ? "This is part of the full course. Your free trial includes the free modules and labs only."
      : access.subscription
        ? "Your plan isn't active. Open Billing to restart it."
        : "Start your free trial to open lessons and labs.";
  return NextResponse.json({ error, locked: true }, { status: 403 });
}

/** For lesson APIs: null when the lesson's module is open to this visitor, otherwise the locked reply. */
export async function guardModule(module: ModuleAccess) {
  const { access } = await currentAccess();
  return canOpenModule(access, module) ? null : lockedResponse(access);
}

export async function guardLab(labId: string) {
  const { access } = await currentAccess();
  return (await canUseLab(access, labId)) ? null : lockedResponse(access);
}

/** Short status text for banners. */
export function trialDaysLeft(sub: Subscription | null) {
  if (!sub?.currentPeriodEnd || sub.status !== "trialing") return 0;
  return Math.max(0, Math.ceil((sub.currentPeriodEnd.getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
}

/** Lock details for pages (plain data, safe to pass to the browser). */
export function lockFor(access: Access, signedIn: boolean) {
  return lockStateFor(access.level, signedIn, !!access.subscription, access.settings.trialDays, access.settings.priceCents);
}

export type BillingNotice = { tone: "info" | "warn"; text: string; cta: string };

/** The strip shown above student pages, or null. */
export function billingNotice(access: Access): BillingNotice | null {
  if (!access.billingOn) return null;
  const sub = access.subscription;
  if (!sub) {
    const days = access.settings.trialDays;
    return {
      tone: "info",
      text: `${access.freeCourses ? "Free courses are open. " : ""}${days > 0 ? `Start your ${days}-day free trial to open every course and lab.` : "Subscribe to open every course and lab."}`,
      cta: days > 0 ? "Start free trial" : "Subscribe",
    };
  }
  if (sub.status === "past_due") return { tone: "warn", text: "Your last payment failed, so lessons and labs are locked.", cta: "Update card" };
  if (sub.status === "trialing" && !sub.cancelAtPeriodEnd) {
    const days = trialDaysLeft(sub);
    return { tone: "info", text: `Free trial: ${days} ${days === 1 ? "day" : "days"} left. The free modules and labs are open.`, cta: "Your plan" };
  }
  if (access.level === "none") return { tone: "warn", text: "Your plan has ended, so lessons and labs are locked.", cta: "Restart plan" };
  return null;
}
