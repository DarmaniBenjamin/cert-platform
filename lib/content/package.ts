import "server-only";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { findLab } from "@/lib/netsim/labs";
import { lintLesson } from "@/lib/lessons/validate";

/**
 * Course packages live in the repository under content/courses/<slug>/:
 *
 *   course.json                         course details and certification objectives
 *   modules/01-<name>/module.json       { key, title, description }
 *   modules/01-<name>/lessons/01-<name>.md   one lesson (header + lesson content)
 *   modules/01-<name>/questions.json    the module's question bank (optional)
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
  options: { text: string; correct: boolean }[];
};

export type PackageModule = { key: string; dir: string; title: string; description: string | null; lessons: PackageLesson[]; questions: PackageQuestion[] };

export type CoursePackage = {
  slug: string;
  details: { name: string; fullName: string; provider: string; category: string; level: string; description: string };
  objectives: { code: string; title: string; description: string | null }[];
  modules: PackageModule[];
  problems: Problem[];
};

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
    objectives: [],
    modules: [],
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

  // modules
  const moduleDirs = await sortedEntries(path.join(root, "modules"), "dir", /^\d+-/);
  if (!moduleDirs.length) problem(path.join(root, "modules"), "No module folders found (expected modules/01-name/).");
  const moduleKeys = new Set<string>();
  const lessonKeys = new Map<string, string>();
  const questionIds = new Set<string>();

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

      const lint = lintLesson(body, { labTaskCount: lab ? lab.tasks.length : null, labTasks });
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
    const questionFile = path.join(dir, "questions.json");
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
      const options = (Array.isArray(raw.options) ? raw.options : []).map((option) => ({
        text: text((option as Record<string, unknown>).text, 500),
        correct: (option as Record<string, unknown>).correct === true,
      }));
      if (options.length < 2 || options.some((option) => !option.text)) problem(questionFile, `${where} (${id}): needs at least two options, each with text.`);
      if (options.filter((option) => option.correct).length !== 1) problem(questionFile, `${where} (${id}): needs exactly one correct option.`);
      const question: PackageQuestion = {
        id,
        file: path.relative(CONTENT_ROOT, questionFile),
        text: text(raw.question, 2000),
        explanation: text(raw.explanation, 2000),
        topic: text(raw.topic, 120),
        difficulty: text(raw.difficulty, 40) || "Beginner",
        lessonKey: text(raw.lesson, 40) || null,
        objectives: list(Array.isArray(raw.objectives) ? (raw.objectives as string[]) : []),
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
      mod.questions.push(question);
    }
    pkg.modules.push(mod);
  }

  // Questions may only point at lessons in this package.
  for (const mod of pkg.modules) {
    for (const question of mod.questions) {
      if (question.lessonKey && !lessonKeys.has(question.lessonKey)) {
        problems.push({ file: question.file, level: "error", message: `Question "${question.id}" refers to lesson "${question.lessonKey}", which isn't in this course.` });
      }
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
