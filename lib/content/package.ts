import "server-only";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { findLab } from "@/lib/netsim/labs";
import { findExamLab } from "@/lib/netsim/exam-labs";
import { lintLesson } from "@/lib/lessons/validate";
import { isQuestionKind, type QuestionKind } from "@/lib/assessments/kinds";

/**
 * Course packages live in the repository under content/courses/<slug>/:
 *
 *   course.json                         course details and certification objectives
 *   modules/01-<name>/module.json       { key, title, description }
 *   modules/01-<name>/lessons/01-<name>.md   one lesson (header + lesson content)
 *   modules/01-<name>/questions.json    the module's question bank (optional)
 *   exams/questions*.json               questions written for the mock exams (optional, one or more files)
 *   exams/exams.json                    timed mock exams drawn from every bank (optional)
 *
 * Folder and file name prefixes set the order. The format is documented in
 * content/COURSE-FORMAT.md. Nothing here touches the database.
 */

export const CONTENT_ROOT = path.join(process.cwd(), "content", "courses");
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const KEY = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/;
const MAX_FILE_BYTES = 300_000;
const DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];

export type Problem = { file: string; line?: number; level: "error" | "warning"; message: string };

export type PackageLesson = {
  key: string;
  file: string;
  title: string;
  description: string | null;
  content: string;
  labId: string | null;
  labTasks: number[] | null;
  labObjectives: string | null;
  objectives: string[];
  questionIds: string[];
  mediaIds: string[];
};

export type PackageQuestion = {
  id: string;
  file: string;
  text: string;
  explanation: string;
  topic: string;
  difficulty: string;
  lessonKey: string | null;
  objectives: string[];
  /** single, multi, order or match (lib/assessments/kinds.ts). */
  kind: QuestionKind;
  /** order: position is the item's place. match: match is its partner. */
  options: { text: string; correct: boolean; position?: number; match?: string; why?: string }[];
};

export type PackageModule = { key: string; dir: string; title: string; description: string | null; lessons: PackageLesson[]; questions: PackageQuestion[] };

/** A timed mock exam. Questions are drawn from every question bank in the course, by domain. */
export type PackageExam = {
  key: string;
  title: string;
  description: string | null;
  questionCount: number;
  timeLimitMinutes: number | null;
  passingScore: number;
  /** Exam domain ("1.0") → share of the questions. Only these domains are used. */
  weights: Record<string, number>;
  /** Exam labs (simulations) this exam can include, by id, and how many each sitting draws. */
  labs: string[];
  labCount: number;
  /** Only questions of these difficulties (e.g. ["Advanced"] for a hard exam); null for all. */
  difficulties: string[] | null;
  /** Only questions with these topics (e.g. a routing-decisions drill); null for all. */
  topics: string[] | null;
  /** "real": the exam simulator (one way only, no flags, a booking verdict at the end); "practice" otherwise. */
  mode: "practice" | "real";
};

export type CoursePackage = {
  slug: string;
  details: { name: string; fullName: string; provider: string; category: string; level: string; description: string };
  /** course.json "image": the course logo, a /path on this site or an https:// address. */
  image: string | null;
  /** course.json "free": true makes the whole course open to every signed-in student, with no plan. */
  free: boolean;
  objectives: { code: string; title: string; description: string | null }[];
  modules: PackageModule[];
  /** exams/questions.json: questions written for the exams, not tied to a lesson. */
  examQuestions: PackageQuestion[];
  exams: PackageExam[];
  /** media/ images used by lessons: file name → full path. Uploaded by the importer. */
  mediaFiles: Record<string, string>;
  problems: Problem[];
};

/** The exam domain of a question ("1.0"), from its first objective. */
export const domainOf = (objectives: string[]) => (objectives[0] ? `${objectives[0].split(".")[0]}.0` : null);

export async function listPackages(): Promise<string[]> {
  try {
    const entries = await readdir(CONTENT_ROOT, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory() && SLUG.test(entry.name)).map((entry) => entry.name).sort();
  } catch {
    return [];
  }
}

async function readText(file: string) {
  const info = await stat(file);
  if (info.size > MAX_FILE_BYTES) throw new Error(`File is larger than ${MAX_FILE_BYTES / 1000} KB.`);
  return readFile(file, "utf8");
}

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await readText(file));
}

async function sortedEntries(dir: string, kind: "dir" | "file", pattern: RegExp) {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    return entries
      .filter((entry) => (kind === "dir" ? entry.isDirectory() : entry.isFile()) && pattern.test(entry.name))
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/**
 * Lesson files start with a header between "---" lines:
 *   key: 1.1
 *   title: What Is a Computer Network?
 *   description: One sentence.
 *   lab: none | basic-lan
 *   labTasks: all | 1, 2, 3
 *   objectives: 1.1.f, 1.1.g
 *   labObjectives:
 *   - one objective per line
 */
function splitHeader(source: string): { header: Map<string, string | string[]>; body: string; bodyLine: number } | null {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  if (lines[0]?.trim() !== "---") return null;
  const end = lines.indexOf("---", 1);
  if (end < 0) return null;
  const header = new Map<string, string | string[]>();
  let listKey: string | null = null;
  for (const raw of lines.slice(1, end)) {
    const line = raw.trim();
    if (!line) continue;
    const item = line.match(/^-\s+(.+)$/);
    if (item && listKey) {
      (header.get(listKey) as string[]).push(item[1].trim());
      continue;
    }
    const pair = line.match(/^([A-Za-z]+):\s*(.*)$/);
    if (!pair) continue;
    if (pair[2] === "") {
      listKey = pair[1];
      header.set(listKey, []);
    } else {
      listKey = null;
      header.set(pair[1], pair[2].trim());
    }
  }
  return { header, body: lines.slice(end + 1).join("\n").trim(), bodyLine: end + 2 };
}

const list = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value : (value ?? "").split(",").map((item) => item.trim()).filter(Boolean);

export async function loadPackage(slug: string): Promise<CoursePackage> {
  if (!SLUG.test(slug)) throw new Error("Invalid course folder name.");
  const root = path.join(CONTENT_ROOT, slug);
  const problems: Problem[] = [];
  const problem = (file: string, message: string, line?: number, level: "error" | "warning" = "error") =>
    problems.push({ file: path.relative(CONTENT_ROOT, file) || file, line, level, message });

  const pkg: CoursePackage = {
    slug,
    details: { name: "", fullName: "", provider: "", category: "", level: "", description: "" },
    image: null,
    free: false,
    objectives: [],
    modules: [],
    examQuestions: [],
    exams: [],
    mediaFiles: {},
    problems,
  };

  // course.json
  const courseFile = path.join(root, "course.json");
  try {
    const raw = (await readJson(courseFile)) as Record<string, unknown>;
    if (raw.slug !== slug) problem(courseFile, `"slug" must be "${slug}" (the folder name).`);
    for (const [field, max] of [["name", 120], ["fullName", 200], ["provider", 120], ["category", 120], ["level", 120], ["description", 4000]] as const) {
      pkg.details[field] = text(raw[field], max);
      if (!pkg.details[field]) problem(courseFile, `"${field}" is required.`);
    }
    if (raw.image !== undefined) {
      const image = text(raw.image, 2000);
      if (/^(https:\/\/|\/)[^\s"'<>]+$/.test(image)) pkg.image = image;
      else problem(courseFile, `"image" must be a /path on this site or an https:// address.`);
    }
    if (raw.free !== undefined && typeof raw.free !== "boolean") problem(courseFile, `"free" must be true or false.`);
    pkg.free = raw.free === true;
    const seen = new Set<string>();
    for (const [index, item] of (Array.isArray(raw.objectives) ? raw.objectives : []).entries()) {
      const objective = item as Record<string, unknown>;
      const code = text(objective.code, 40);
      const title = text(objective.title, 300);
      if (!code || !title) problem(courseFile, `Objective ${index + 1} needs a code and a title.`);
      else if (seen.has(code)) problem(courseFile, `Objective code "${code}" is listed twice.`);
      else {
        seen.add(code);
        pkg.objectives.push({ code, title, description: text(objective.description, 1000) || null });
      }
    }
  } catch (error) {
    problem(courseFile, `Can't read course.json: ${error instanceof Error ? error.message : error}`);
    return pkg;
  }
  const objectiveCodes = new Set(pkg.objectives.map((objective) => objective.code));
  const checkObjectives = (file: string, codes: string[], line?: number) => {
    for (const code of codes) if (!objectiveCodes.has(code)) problem(file, `Objective "${code}" isn't in course.json.`, line);
  };

  const questionIds = new Set<string>();

  /** Reads a questions.json file (missing is fine) into target. */
  const readQuestions = async (questionFile: string, target: PackageQuestion[]) => {
    let rawQuestions: unknown = null;
    try {
      rawQuestions = await readJson(questionFile);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") problem(questionFile, `Can't read questions.json: ${error instanceof Error ? error.message : error}`);
    }
    if (rawQuestions !== null && !Array.isArray(rawQuestions)) problem(questionFile, "questions.json must be a list.");
    for (const [index, item] of (Array.isArray(rawQuestions) ? rawQuestions : []).entries()) {
      const raw = item as Record<string, unknown>;
      const where = `Question ${index + 1}`;
      const id = text(raw.id, 60);
      if (!/^[a-z][a-z0-9-]{0,59}$/.test(id)) problem(questionFile, `${where}: "id" is required (lowercase letters, numbers, hyphens).`);
      else if (questionIds.has(id)) problem(questionFile, `${where}: id "${id}" is used twice.`);
      questionIds.add(id);
      // Formats: "options" with one correct (single) or several ("kind": "multi"); "items" in the
      // right order ("kind": "order"); "pairs" of [item, partner] ("kind": "match").
      const kind: QuestionKind = raw.kind === undefined ? "single" : isQuestionKind(raw.kind) ? raw.kind : "single";
      if (raw.kind !== undefined && !isQuestionKind(raw.kind)) problem(questionFile, `${where} (${id}): "kind" must be single, multi, order or match.`);
      let options: PackageQuestion["options"] = [];
      if (kind === "order") {
        options = (Array.isArray(raw.items) ? raw.items : []).map((item, position) => ({ text: text(item, 500), correct: false, position }));
        if (options.length < 3 || options.some((option) => !option.text)) problem(questionFile, `${where} (${id}): an order question needs "items": at least three, in the right order.`);
        if (new Set(options.map((option) => option.text)).size !== options.length) problem(questionFile, `${where} (${id}): each item must be different.`);
      } else if (kind === "match") {
        options = (Array.isArray(raw.pairs) ? raw.pairs : []).map((pair) => {
          const [item, partner] = Array.isArray(pair) ? pair : [];
          return { text: text(item, 300), correct: false, match: text(partner, 300) };
        });
        if (options.length < 2 || options.some((option) => !option.text || !option.match)) problem(questionFile, `${where} (${id}): a match question needs "pairs": at least two [item, partner] pairs.`);
        if (new Set(options.map((option) => option.text)).size !== options.length || new Set(options.map((option) => option.match)).size !== options.length) {
          problem(questionFile, `${where} (${id}): each item and each partner must be different.`);
        }
      } else {
        // Each option can say why it is right or wrong ("why"), for the answer review.
        options = (Array.isArray(raw.options) ? raw.options : []).map((option) => {
          const why = text((option as Record<string, unknown>).why, 1000);
          return { text: text((option as Record<string, unknown>).text, 500), correct: (option as Record<string, unknown>).correct === true, ...(why ? { why } : {}) };
        });
        const correct = options.filter((option) => option.correct).length;
        if (options.length < 2 || options.some((option) => !option.text)) problem(questionFile, `${where} (${id}): needs at least two options, each with text.`);
        if (kind === "single" && correct !== 1) problem(questionFile, `${where} (${id}): needs exactly one correct option.`);
        if (kind === "multi" && (options.length < 3 || correct < 2 || correct === options.length)) {
          problem(questionFile, `${where} (${id}): a multi question needs at least three options, two or more correct, and at least one wrong.`);
        }
      }
      const question: PackageQuestion = {
        id,
        file: path.relative(CONTENT_ROOT, questionFile),
        text: text(raw.question, 2000),
        explanation: text(raw.explanation, 2000),
        topic: text(raw.topic, 120),
        difficulty: text(raw.difficulty, 40) || "Beginner",
        lessonKey: text(raw.lesson, 40) || null,
        objectives: list(Array.isArray(raw.objectives) ? (raw.objectives as string[]) : []),
        kind,
        options,
      };
      if (!question.text) problem(questionFile, `${where} (${id}): "question" is required.`);
      if (!question.explanation) problem(questionFile, `${where} (${id}): "explanation" is required.`);
      if (!question.topic) problem(questionFile, `${where} (${id}): "topic" is required.`);
      if (!DIFFICULTIES.includes(question.difficulty)) problem(questionFile, `${where} (${id}): difficulty must be ${DIFFICULTIES.join(", ")}.`);
      const domain = text(raw.domain, 10);
      if (domain && question.objectives.some((code) => `${code.split(".")[0]}.0` !== domain)) {
        problem(questionFile, `${where} (${id}): domain ${domain} doesn't match objectives ${question.objectives.join(", ")}.`);
      }
      checkObjectives(questionFile, question.objectives);
      target.push(question);
    }
  };

  // modules
  const moduleDirs = await sortedEntries(path.join(root, "modules"), "dir", /^\d+-/);
  if (!moduleDirs.length) problem(path.join(root, "modules"), "No module folders found (expected modules/01-name/).");
  const moduleKeys = new Set<string>();
  const lessonKeys = new Map<string, string>();

  for (const dirName of moduleDirs) {
    const dir = path.join(root, "modules", dirName);
    const moduleFile = path.join(dir, "module.json");
    let mod: PackageModule;
    try {
      const raw = (await readJson(moduleFile)) as Record<string, unknown>;
      const key = text(raw.key, 40);
      if (!KEY.test(key)) problem(moduleFile, '"key" is required (letters, numbers, ".", "-", "_").');
      else if (moduleKeys.has(key)) problem(moduleFile, `Module key "${key}" is used twice.`);
      moduleKeys.add(key);
      mod = { key, dir: dirName, title: text(raw.title, 150), description: text(raw.description, 1000) || null, lessons: [], questions: [] };
      if (!mod.title) problem(moduleFile, '"title" is required.');
    } catch (error) {
      problem(moduleFile, `Can't read module.json: ${error instanceof Error ? error.message : error}`);
      continue;
    }

    // lessons
    for (const fileName of await sortedEntries(path.join(dir, "lessons"), "file", /^\d+-.*\.md$/)) {
      const file = path.join(dir, "lessons", fileName);
      const split = splitHeader(await readText(file));
      if (!split) {
        problem(file, 'The file must start with a header between "---" lines.', 1);
        continue;
      }
      const { header, body, bodyLine } = split;
      const get = (name: string) => (typeof header.get(name) === "string" ? (header.get(name) as string) : "");
      const key = get("key");
      if (!KEY.test(key)) problem(file, '"key" is required in the header.', 1);
      else if (lessonKeys.has(key)) problem(file, `Lesson key "${key}" is also used in ${lessonKeys.get(key)}.`, 1);
      lessonKeys.set(key, fileName);
      const title = get("title").slice(0, 200);
      if (!title) problem(file, '"title" is required in the header.', 1);

      const labName = get("lab");
      const lab = labName && labName !== "none" ? findLab(labName) : undefined;
      if (labName && labName !== "none" && !lab) problem(file, `Unknown lab "${labName}".`, 1);
      let labTasks: number[] | null = null;
      const taskText = get("labTasks");
      if (lab && taskText && taskText !== "all") {
        const numbers = taskText.split(",").map((value) => Number(value.trim()));
        if (numbers.some((n) => !Number.isInteger(n) || n < 1 || n > lab.tasks.length)) problem(file, `"labTasks" must be "all" or task numbers 1–${lab.tasks.length}.`, 1);
        else labTasks = [...new Set(numbers)].sort((a, b) => a - b);
        if (labTasks && labTasks.length === lab.tasks.length) labTasks = null;
      }
      const labObjectives = list(header.get("labObjectives")).join("\n").slice(0, 2000) || null;
      const objectives = list(header.get("objectives"));
      checkObjectives(file, objectives, 1);

      // Images in the package's media/ folder: ![caption](media/name.png). The importer uploads them.
      const packageImage = /^(!\[[^\]]*\]\()media\/([^)\s]*)\)$/gm;
      for (const match of body.matchAll(packageImage)) {
        const name = match[2];
        const line = body.slice(0, match.index).split("\n").length + bodyLine - 1;
        if (!/^[A-Za-z0-9._-]+\.(png|jpe?g|gif|webp|svg)$/i.test(name)) {
          problem(file, `Image "media/${name}" must be a PNG, JPEG, GIF, WebP or SVG file name (letters, numbers, ".", "-", "_").`, line);
          continue;
        }
        const full = path.join(root, "media", name);
        if (!(await stat(full).catch(() => null))?.isFile()) problem(file, `Image "media/${name}" isn't in the package's media folder.`, line);
        else pkg.mediaFiles[name] = full;
      }
      // Linted as if the images were already uploaded.
      const lint = lintLesson(body.replace(packageImage, (_, start: string, name: string) => `${start}https://package.local/media/${name})`), {
        labTaskCount: lab ? lab.tasks.length : null,
        labTasks,
      });
      for (const issue of lint.issues) problem(file, issue.message, issue.line + bodyLine - 1, issue.level);
      mod.lessons.push({
        key,
        file: fileName,
        title,
        description: get("description").slice(0, 500) || null,
        content: body,
        labId: lab ? lab.id : null,
        labTasks,
        labObjectives: lab ? labObjectives : null,
        objectives,
        questionIds: lint.questionIds,
        mediaIds: lint.mediaIds,
      });
    }

    // question bank
    await readQuestions(path.join(dir, "questions.json"), mod.questions);
    pkg.modules.push(mod);
  }

  // exams
  const examDir = path.join(root, "exams");
  // exams/questions.json, or several files such as questions-1-network-fundamentals.json.
  for (const fileName of await sortedEntries(examDir, "file", /^questions.*\.json$/)) {
    await readQuestions(path.join(examDir, fileName), pkg.examQuestions);
  }
  const examFile = path.join(examDir, "exams.json");
  let rawExams: unknown = null;
  try {
    rawExams = await readJson(examFile);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") problem(examFile, `Can't read exams.json: ${error instanceof Error ? error.message : error}`);
  }
  if (rawExams !== null && !Array.isArray(rawExams)) problem(examFile, "exams.json must be a list.");
  const domainCodes = new Set(pkg.objectives.map((objective) => objective.code).filter((code) => /^\d+\.0$/.test(code)));
  const everyQuestion = [...pkg.modules.flatMap((mod) => mod.questions), ...pkg.examQuestions];
  const examKeys = new Set<string>();
  for (const [index, item] of (Array.isArray(rawExams) ? rawExams : []).entries()) {
    const raw = item as Record<string, unknown>;
    const where = `Exam ${index + 1}`;
    const key = text(raw.key, 40);
    if (!KEY.test(key)) problem(examFile, `${where}: "key" is required (letters, numbers, ".", "-", "_").`);
    else if (examKeys.has(key)) problem(examFile, `${where}: key "${key}" is used twice.`);
    examKeys.add(key);
    const title = text(raw.title, 150);
    if (!title) problem(examFile, `${where}: "title" is required.`);
    const whole = (value: unknown, min: number, max: number) => (Number.isInteger(value) && (value as number) >= min && (value as number) <= max ? (value as number) : null);
    const questionCount = whole(raw.questionCount, 1, 200);
    if (questionCount === null) problem(examFile, `${where}: "questionCount" must be a whole number from 1 to 200.`);
    const timeLimitMinutes = raw.timeLimitMinutes == null ? null : whole(raw.timeLimitMinutes, 1, 300);
    if (raw.timeLimitMinutes != null && timeLimitMinutes === null) problem(examFile, `${where}: "timeLimitMinutes" must be a whole number from 1 to 300.`);
    const passingScore = whole(raw.passingScore, 1, 100);
    if (passingScore === null) problem(examFile, `${where}: "passingScore" must be a whole number from 1 to 100.`);
    const weights: Record<string, number> = {};
    const rawWeights = raw.domains && typeof raw.domains === "object" && !Array.isArray(raw.domains) ? (raw.domains as Record<string, unknown>) : {};
    for (const [code, weight] of Object.entries(rawWeights)) {
      if (!domainCodes.has(code)) problem(examFile, `${where}: "${code}" isn't an exam domain in course.json (domains look like "1.0").`);
      else if (typeof weight !== "number" || !(weight > 0)) problem(examFile, `${where}: the share for ${code} must be a number above 0.`);
      else weights[code] = weight;
    }
    if (!Object.keys(weights).length) problem(examFile, `${where}: "domains" must list at least one exam domain and its share, e.g. { "1.0": 20 }.`);
    // "difficulty": "Advanced" (or a list) limits the exam to questions of those difficulties.
    const rawDifficulty = raw.difficulty == null ? null : Array.isArray(raw.difficulty) ? raw.difficulty : [raw.difficulty];
    const difficulties = rawDifficulty ? rawDifficulty.filter((item): item is string => typeof item === "string" && DIFFICULTIES.includes(item)) : null;
    if (rawDifficulty && (!difficulties?.length || difficulties.length !== rawDifficulty.length)) problem(examFile, `${where}: "difficulty" must be one or more of ${DIFFICULTIES.join(", ")}.`);
    // "topics": ["Longest prefix match", ...] limits the exam to questions with those topics.
    const rawTopics = raw.topics == null ? null : Array.isArray(raw.topics) ? raw.topics : [raw.topics];
    const topics = rawTopics ? rawTopics.filter((item): item is string => typeof item === "string" && item.trim() !== "").map((item) => item.trim()) : null;
    if (rawTopics && (!topics?.length || topics.length !== rawTopics.length)) problem(examFile, `${where}: "topics" must be a list of question topics.`);
    for (const topic of topics ?? []) {
      if (!everyQuestion.some((question) => question.topic === topic)) problem(examFile, `${where}: no question has the topic "${topic}".`, undefined, "warning");
    }
    const pool = everyQuestion.filter(
      (question) => (domainOf(question.objectives) ?? "") in weights && (!difficulties || difficulties.includes(question.difficulty)) && (!topics || topics.includes(question.topic))
    ).length;
    if (questionCount && pool < questionCount) problem(examFile, `${where}: only ${pool} questions are available in its domains${difficulties ? ` at ${difficulties.join("/")} difficulty` : ""}${topics ? " with its topics" : ""}, fewer than the ${questionCount} it asks for.`, undefined, "warning");
    const labs: string[] = [];
    if (raw.labs != null && !Array.isArray(raw.labs)) problem(examFile, `${where}: "labs" must be a list of exam lab ids.`);
    for (const id of Array.isArray(raw.labs) ? raw.labs : []) {
      const lab = typeof id === "string" ? findExamLab(id) : undefined;
      if (!lab) problem(examFile, `${where}: "${String(id)}" isn't an exam lab (see lib/netsim/exam-labs.ts).`);
      else if (!(lab.domain in weights)) problem(examFile, `${where}: exam lab "${lab.id}" is for domain ${lab.domain}, which this exam doesn't cover.`);
      else if (!labs.includes(lab.id)) labs.push(lab.id);
    }
    const labCount = raw.labCount == null ? labs.length : whole(raw.labCount, 0, 10);
    if (labCount === null) problem(examFile, `${where}: "labCount" must be a whole number from 0 to 10.`);
    else if (labCount > labs.length) problem(examFile, `${where}: "labCount" is ${labCount} but only ${labs.length} exam labs are listed.`);
    if (raw.mode != null && raw.mode !== "practice" && raw.mode !== "real") problem(examFile, `${where}: "mode" must be "practice" or "real".`);
    const mode = raw.mode === "real" ? "real" : "practice";
    if (questionCount && passingScore && title && KEY.test(key) && labCount !== null) {
      pkg.exams.push({ mode, key, title, description: text(raw.description, 1000) || null, questionCount, timeLimitMinutes, passingScore, weights, labs, labCount: Math.min(labCount, labs.length), difficulties: difficulties?.length ? difficulties : null, topics: topics?.length ? topics : null });
    }
  }

  // Questions may only point at lessons in this package.
  for (const question of [...pkg.modules.flatMap((mod) => mod.questions), ...pkg.examQuestions]) {
    if (question.lessonKey && !lessonKeys.has(question.lessonKey)) {
      problems.push({ file: question.file, level: "error", message: `Question "${question.id}" refers to lesson "${question.lessonKey}", which isn't in this course.` });
    }
  }
  return pkg;
}

export const hasErrors = (pkg: CoursePackage) => pkg.problems.some((problem) => problem.level === "error");

/**
 * Which exam objectives the lessons cover. Only the most specific objectives
 * are counted (1.1.a rather than 1.1, never the 1.0 domains); linking a lesson
 * to a parent objective covers all of its sub-objectives.
 */
export function objectiveCoverage(pkg: CoursePackage) {
  const codes = pkg.objectives.map((objective) => objective.code);
  const leaves = pkg.objectives.filter(
    (objective) => !/^\d+\.0$/.test(objective.code) && !codes.some((code) => code.startsWith(`${objective.code}.`))
  );
  const linked = new Set(pkg.modules.flatMap((mod) => mod.lessons.flatMap((lesson) => lesson.objectives)));
  const isCovered = (code: string) => {
    const parts = code.split(".");
    for (let length = parts.length; length >= 2; length--) if (linked.has(parts.slice(0, length).join("."))) return true;
    return false;
  };
  const missing = leaves.filter((objective) => !isCovered(objective.code));
  return { total: leaves.length, covered: leaves.length - missing.length, missing };
}
