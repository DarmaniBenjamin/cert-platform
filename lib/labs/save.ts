import { prisma } from "@/lib/prisma";
import { Lab, type LabSnapshot } from "@/lib/netsim/lab";
import type { LabSpec } from "@/lib/netsim/labs";

/** A lab's saved work as the page and the browser see it. */
export type LabSaveView = { snapshot: LabSnapshot; savedAt: number };

/** The student's saved work in a standalone lab, if any. */
export async function loadLabSave(studentId: string, labId: string): Promise<LabSaveView | null> {
  const row = await prisma.labSave.findUnique({ where: { studentId_labId: { studentId, labId } } });
  if (!row) return null;
  try {
    return { snapshot: JSON.parse(row.snapshot) as LabSnapshot, savedAt: row.savedAt.getTime() };
  } catch {
    return null;
  }
}

/**
 * Store the student's latest work. `snapshot: null` means they reset the lab, so the saved
 * copy is removed. A copy older than the one already stored (another tab or device saved
 * something newer) is ignored. The snapshot must load as this lab, so junk is never stored.
 */
export async function storeLabSave(studentId: string, spec: LabSpec, snapshot: unknown, savedAtMs: number) {
  // The browser's clock decides the order, but never further ahead than a minute from now.
  const savedAt = new Date(Math.min(savedAtMs, Date.now() + 60_000));
  const where = { studentId_labId: { studentId, labId: spec.id } };
  const current = await prisma.labSave.findUnique({ where, select: { savedAt: true } });
  if (current && current.savedAt.getTime() > savedAt.getTime()) return { stored: false as const };

  if (snapshot === null) {
    await prisma.labSave.deleteMany({ where: { studentId, labId: spec.id } });
    return { stored: true as const };
  }
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return { error: "Invalid lab configuration." };
  let clean: LabSnapshot;
  try {
    clean = Lab.fromSnapshot(spec, snapshot as LabSnapshot).snapshot();
  } catch {
    return { error: "Invalid lab configuration." };
  }
  const json = JSON.stringify(clean);
  await prisma.labSave.upsert({
    where,
    create: { studentId, labId: spec.id, snapshot: json, savedAt },
    update: { snapshot: json, savedAt },
  });
  return { stored: true as const };
}
