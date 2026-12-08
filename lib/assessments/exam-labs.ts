import { Lab, type LabSnapshot } from "@/lib/netsim/lab";
import { findExamLab, type ExamLabSpec } from "@/lib/netsim/exam-labs";
import { safeJson, shuffle } from "@/lib/assessments/exam";

/** The exam labs an exam can use (unknown ids, e.g. a lab removed from the code, are skipped). */
export function examLabPool(examLabs: string | null): ExamLabSpec[] {
  return safeJson<unknown[]>(examLabs, [])
    .map((id) => (typeof id === "string" ? findExamLab(id) : undefined))
    .filter((lab): lab is ExamLabSpec => !!lab);
}

/** Labs for one sitting: as many different domains as possible, in a random order. */
export function drawLabs(pool: ExamLabSpec[], count: number) {
  const picked: ExamLabSpec[] = [];
  const shuffled = shuffle(pool);
  for (const lab of shuffled) if (picked.length < count && !picked.some((item) => item.domain === lab.domain)) picked.push(lab);
  for (const lab of shuffled) if (picked.length < count && !picked.includes(lab)) picked.push(lab);
  return picked;
}

/** What the student sees of a lab: the scenario and tasks, never the checks. */
export const presentLab = (lab: ExamLabSpec) => ({
  id: lab.id,
  title: lab.title,
  domain: lab.domain,
  scenario: lab.scenario,
  tasks: lab.tasks.map((task) => ({ title: task.title, detail: task.detail })),
});

/** Keeps saved work only for the sitting's labs, as plain objects, within a size limit. */
export function cleanLabState(raw: unknown, labIds: string[]) {
  const state: Record<string, LabSnapshot> = {};
  if (!raw || typeof raw !== "object") return state;
  for (const id of labIds) {
    const snapshot = (raw as Record<string, unknown>)[id];
    if (snapshot && typeof snapshot === "object" && !Array.isArray(snapshot) && JSON.stringify(snapshot).length < 400_000) state[id] = snapshot as LabSnapshot;
  }
  return state;
}

export type LabResult = { labId: string; title: string; domain: string; tasks: { title: string; detail: string; passed: boolean }[] };

/** Mark each lab from the saved configuration: one mark per task that is complete. */
export function gradeLabs(labIds: string[], state: Record<string, LabSnapshot>): LabResult[] {
  return labIds
    .map((id) => findExamLab(id))
    .filter((lab): lab is ExamLabSpec => !!lab)
    .map((lab) => {
      let progress: boolean[] = lab.tasks.map(() => false);
      const snapshot = state[lab.id];
      if (snapshot) {
        try {
          progress = Lab.fromSnapshot(lab, snapshot).progress();
        } catch {
          // An unreadable snapshot earns nothing.
        }
      }
      return { labId: lab.id, title: lab.title, domain: lab.domain, tasks: lab.tasks.map((task, index) => ({ title: task.title, detail: task.detail, passed: !!progress[index] })) };
    });
}
