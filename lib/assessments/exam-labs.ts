import { Lab, type LabSnapshot } from "@/lib/netsim/lab";
import { findExamLab, type ExamLabSpec } from "@/lib/netsim/exam-labs";
import { safeJson, shuffle } from "@/lib/assessments/exam";
import { EXAM_LAB_REVIEWS, type TaskReview } from "@/lib/netsim/exam-lab-review";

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

/** What the result page shows for a lab task the student didn't complete. */
export type TaskReviewView = {
  /** What the task needed, why, and the usual mistakes. */
  explain: string;
  /** A model answer with the real prompts: one block per device. */
  answer: { device: string; lines: [prompt: string, command: string][] }[];
  /** The show commands run on the student's own network at submission, with their output. */
  yours: { device: string; prompt: string; command: string; output: string[] }[];
};

export type LabResult = {
  labId: string;
  title: string;
  domain: string;
  tasks: { title: string; detail: string; passed: boolean; review?: TaskReviewView }[];
};

/** Model answers with prompts, worked out once per lab task by replaying them in a fresh lab. */
const answerCache = new Map<string, TaskReviewView["answer"]>();

function modelAnswer(spec: ExamLabSpec, index: number, review: TaskReview) {
  const key = `${spec.id}:${index}`;
  const cached = answerCache.get(key);
  if (cached) return cached;
  const lab = new Lab(spec, 0);
  for (const id of lab.order) if (lab.device(id).ios) lab.submit(id, "no");
  const answer = review.answer.map((block) => {
    const lines: [string, string][] = [];
    for (const line of block.lines) {
      if (line.startsWith("!")) {
        lines.push(["", line.slice(1).trim()]);
        continue;
      }
      const prompt = lab.prompt(block.on);
      // "enable" at a prompt that is already privileged changes nothing, so it isn't shown.
      if (!(line === "enable" && prompt.endsWith("#"))) lines.push([prompt, line]);
      lab.submit(block.on, line);
    }
    return { device: lab.displayName(block.on), lines };
  });
  answerCache.set(key, answer);
  return answer;
}

/** Run show commands on a copy of the student's network and return what they print. */
function theirOutput(spec: ExamLabSpec, snapshot: LabSnapshot | undefined, verify: TaskReview["verify"]) {
  let lab: Lab;
  try {
    lab = snapshot ? Lab.fromSnapshot(spec, snapshot) : new Lab(spec, 0);
  } catch {
    return [];
  }
  // Every console at the privileged prompt, so show commands run whatever mode the student left it in.
  for (const id of lab.order) {
    const ios = lab.device(id).ios;
    if (!ios) continue;
    lab.device(id).pending = null;
    ios.session.mode = "priv";
  }
  return verify.map(([id, command]) => {
    const dev = lab.device(id);
    const before = dev.screen.length;
    const prompt = lab.prompt(id);
    try {
      lab.submit(id, command);
    } catch {
      return { device: lab.displayName(id), prompt, command, output: ["(couldn't run this command on your network)"] };
    }
    // The command's own output, without the echoed command and the next prompt.
    const output = dev.screen.slice(before + 1).filter((line, index, all) => !(index === all.length - 1 && line.trim() === ""));
    while (output.length && output[0].trim() === "") output.shift();
    return { device: lab.displayName(id), prompt, command, output: output.length > 60 ? [...output.slice(0, 60), `… (${output.length - 60} more lines)`] : output };
  });
}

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
      const reviews = EXAM_LAB_REVIEWS[lab.id] ?? [];
      return {
        labId: lab.id,
        title: lab.title,
        domain: lab.domain,
        tasks: lab.tasks.map((task, index) => {
          const passed = !!progress[index];
          const review = reviews[index];
          // A task that wasn't completed gets the full review: why, a model answer, and what the student's network showed.
          if (passed || !review) return { title: task.title, detail: task.detail, passed };
          let view: TaskReviewView | undefined;
          try {
            view = { explain: review.explain, answer: modelAnswer(lab, index, review), yours: theirOutput(lab, snapshot, review.verify) };
          } catch {
            view = undefined;
          }
          return { title: task.title, detail: task.detail, passed, review: view };
        }),
      };
    });
}
