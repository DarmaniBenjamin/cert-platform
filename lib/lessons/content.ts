/**
 * Lesson content format.
 *
 * Lessons are stored as plain text in `Lesson.content`. Plain text keeps
 * rendering exactly as before (paragraphs with their line breaks). Authors can
 * also use a small, Markdown-like markup:
 *
 *   ## Section title          collapsible, numbered lesson section
 *   ### Heading               heading inside a section
 *   **bold**, `code`          inline formatting
 *   - item                    bullet list
 *   ![Figure 1 – caption](https://example.com/diagram.png)
 *   > Note text               instructional note / callout
 *   ```cli                    CLI example (terminal style)
 *   SW1# show vlan brief
 *   ```
 *   ```correction             hidden behind a "Show correction" button
 *   SW1# show interfaces status
 *   ```
 *   ```walkthrough How PC1 reaches the server     step-by-step packet walk-through
 *   devices: PC1 | S1 | R1 | SERVER
 *   ---
 *   at: PC1 > S1              the packet moves (or "at: R1" when it is handled there)
 *   title: PC1 asks for R1's MAC address
 *   Ethernet: 0060.2f81.4ab1 > ffff.ffff.ffff    any other "Name: value" line is a header row
 *   ARP: Who has 192.168.1.1? Tell 192.168.1.10
 *   text: What is happening and why, in plain words.
 *   ---
 *   (more steps)
 *   ```
 *   ? Question = answer | other accepted answer      short-answer check
 *   ? [lan-acronym] Question = answer                 same, with a fixed id (recommended)
 *   ? Question                                       multiple choice, then
 *   ( ) wrong option                                 one option per line,
 *   (x) correct option                               (x) marks the answer
 *   | Col | Col |              a table: a header row, a |---|---| line, then rows
 *   ```python Title           runnable Python; optional first lines "#! lab: auto-branch"
 *   #! expect: text           (a network the script can reach) and "#! expect: ..." (text the
 *   print("hello")            output must contain for the exercise to count as done)
 *   ```
 *   [task 2]                  live status card for task 2 of the lesson's lab
 *   [drill mask, subnet-facts 5]  practice drill; 5 correct answers completes it
 *   [interactive block-size]      an interactive explainer or practice tool (see lib/interactive.ts)
 */

import { parseInteractive, type InteractiveName } from "@/lib/interactive";
import { GLOSSARY, glossaryTermsIn, type GlossaryEntry } from "@/lib/glossary";

export type Inline = { kind: "text" | "bold" | "code"; text: string };

export type Block =
  | { type: "heading"; text: string }
  | { type: "paragraph"; lines: Inline[][] }
  | { type: "list"; items: Inline[][] }
  | { type: "image"; src: string; caption: string }
  | { type: "note"; lines: Inline[][] }
  | { type: "cli"; text: string; label: string }
  | { type: "correction"; id: string; text: string; label: string }
  | { type: "short"; id: string; question: string; answers: string[] }
  | { type: "choice"; id: string; question: string; options: { text: string; correct: boolean }[] }
  | { type: "task"; index: number }
  | { type: "drill"; kinds: string[]; goal: number }
  | { type: "interactive"; name: InteractiveName; kinds: string[] }
  | { type: "table"; header: Inline[][]; rows: Inline[][][] }
  | { type: "python"; title: string; code: string; lab: string | null; expect: string[] }
  | { type: "walkthrough"; title: string; devices: string[]; steps: WalkStep[] };

/** One step of a packet walk-through: where the packet is, what it carries, what's happening. */
export type WalkStep = { from: string; to: string | null; title: string; headers: { name: string; value: string }[]; text: string };

/** Reads a ```python block: "#! lab:" and "#! expect:" lines at the top, then the code. */
export function parsePython(title: string, text: string): Extract<Block, { type: "python" }> {
  const lines = text.split("\n");
  let lab: string | null = null;
  const expect: string[] = [];
  while (lines.length && /^#!\s*\w+:/.test(lines[0])) {
    const [, key, value] = lines.shift()!.match(/^#!\s*(\w+):\s*(.*)$/)!;
    if (key.toLowerCase() === "lab") lab = value.trim() || null;
    else if (key.toLowerCase() === "expect" && value.trim()) expect.push(value.trim());
  }
  return { type: "python", title: title.trim() || "Try it", code: lines.join("\n").replace(/^\n+/, ""), lab, expect };
}

/** Reads a ```walkthrough block. Steps are separated by lines of three dashes. */
export function parseWalkthrough(title: string, text: string): Extract<Block, { type: "walkthrough" }> {
  const [head, ...parts] = text.split(/^\s*---\s*$/m);
  const devices = (head.match(/^\s*devices:\s*(.+)$/im)?.[1] ?? "")
    .split("|")
    .map((name) => name.trim())
    .filter(Boolean);
  const steps = parts
    .map((part): WalkStep | null => {
      const step: WalkStep = { from: "", to: null, title: "", headers: [], text: "" };
      for (const raw of part.split("\n")) {
        const line = raw.trim();
        const field = line.match(/^([A-Za-z0-9 /.-]{1,24}):\s*(.*)$/);
        if (!field) {
          if (line && step.text) step.text += " " + line;
          continue;
        }
        const key = field[1].trim();
        const value = field[2].trim();
        if (/^at$/i.test(key)) {
          const [from, to] = value.split(">").map((name) => name.trim());
          step.from = from ?? "";
          step.to = to || null;
        } else if (/^title$/i.test(key)) step.title = value;
        else if (/^text$/i.test(key)) step.text = value;
        else step.headers.push({ name: key, value });
      }
      return step.from ? step : null;
    })
    .filter((step): step is WalkStep => !!step);
  return { type: "walkthrough", title, devices, steps };
}

export type Section = { title: string | null; blocks: Block[] };

export type QuestionBlock = Extract<Block, { type: "short" | "choice" }>;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const pattern = /(\*\*([^*]+)\*\*|`([^`]+)`)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index! > last) out.push({ kind: "text", text: text.slice(last, match.index) });
    if (match[2] !== undefined) out.push({ kind: "bold", text: match[2] });
    else out.push({ kind: "code", text: match[3] });
    last = match.index! + match[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

const SAFE_URL = /^(https?:\/\/|\/)[^\s"'<>]+$/i;

/** Turn lesson content into sections of blocks. Never throws: unknown lines are text. */
export function parseLesson(content: string): Section[] {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const sections: Section[] = [{ title: null, blocks: [] }];
  let questionCount = 0;
  let correctionCount = 0;
  const usedIds = new Set<string>();
  let paragraph: string[] = [];

  const current = () => sections[sections.length - 1];
  const flush = () => {
    if (paragraph.length) current().blocks.push({ type: "paragraph", lines: paragraph.map(parseInline) });
    paragraph = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();

    const fence = line.match(/^```\s*([a-z]*)\s*(.*)$/i);
    if (fence) {
      flush();
      const kind = fence[1].toLowerCase();
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) body.push(lines[i++]);
      const text = body.join("\n").replace(/\s+$/, "");
      if (kind === "correction" || kind === "solution") current().blocks.push({ type: "correction", id: `c${++correctionCount}`, text, label: fence[2] || "Show correction" });
      else if (kind === "walkthrough") current().blocks.push(parseWalkthrough(fence[2] || "Follow the packet", text));
      else if (kind === "python") current().blocks.push(parsePython(fence[2], text));
      else current().blocks.push({ type: "cli", text, label: fence[2] });
      continue;
    }

    if (!line) {
      flush();
      continue;
    }

    const section = line.match(/^##\s+(.+)$/);
    if (section && !line.startsWith("###")) {
      flush();
      sections.push({ title: section[1].trim(), blocks: [] });
      continue;
    }

    const heading = line.match(/^###\s+(.+)$/);
    if (heading) {
      flush();
      current().blocks.push({ type: "heading", text: heading[1].trim() });
      continue;
    }

    const image = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (image && SAFE_URL.test(image[2])) {
      flush();
      current().blocks.push({ type: "image", caption: image[1].trim(), src: image[2] });
      continue;
    }

    const task = line.match(/^\[task\s+(\d+)\]$/i);
    if (task) {
      flush();
      current().blocks.push({ type: "task", index: Number(task[1]) - 1 });
      continue;
    }

    // "[drill mask, subnet-facts 5]": practice questions of those kinds; 5 correct completes it.
    const drill = line.match(/^\[drill\s+([a-z0-9-]+(?:\s*,\s*[a-z0-9-]+)*)(?:\s+(\d+))?\]$/i);
    if (drill) {
      flush();
      const goal = Math.min(20, Math.max(1, Number(drill[2] ?? 5)));
      current().blocks.push({ type: "drill", kinds: drill[1].split(",").map((kind) => kind.trim().toLowerCase()), goal });
      continue;
    }

    // "[interactive speed subnetting]": an interactive explainer or practice tool.
    const interactive = parseInteractive(line);
    if (interactive) {
      flush();
      current().blocks.push({ type: "interactive", ...interactive });
      continue;
    }

    if (line.startsWith(">")) {
      flush();
      const note: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) note.push(lines[i++].trim().replace(/^>\s?/, ""));
      i--;
      current().blocks.push({ type: "note", lines: note.map(parseInline) });
      continue;
    }

    // A table: "| a | b |" rows, the second being the |---|---| separator.
    if (line.startsWith("|") && /^\|[\s:|-]+\|?$/.test(lines[i + 1]?.trim() ?? "") && lines[i + 1].includes("-")) {
      flush();
      const cells = (row: string) =>
        row
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((cell) => parseInline(cell.trim()));
      const header = cells(line);
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(cells(lines[i++]));
      i--;
      current().blocks.push({ type: "table", header, rows });
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      flush();
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) items.push(lines[i++].trim().replace(/^[-*]\s+/, ""));
      i--;
      current().blocks.push({ type: "list", items: items.map(parseInline) });
      continue;
    }

    const question = line.match(/^\?\s+(.+)$/);
    if (question) {
      flush();
      // "? [lan-acronym] Question" gives the question a fixed id, so saved answers stay
      // attached to it when the lesson is edited or reordered. Without one, ids are positional.
      const fixed = question[1].match(/^\[([a-z][a-z0-9-]{0,39})\]\s+(.+)$/);
      const usable = fixed && !/^q\d+$/.test(fixed[1]) && !usedIds.has(fixed[1]);
      const id = usable ? fixed[1] : `q${++questionCount}`;
      usedIds.add(id);
      const [prompt, answerText] = splitAnswer(usable ? fixed[2] : fixed ? fixed[2] : question[1]);
      if (answerText !== null) {
        const answers = answerText.split("|").map((item) => item.trim()).filter(Boolean);
        current().blocks.push({ type: "short", id, question: prompt, answers });
        continue;
      }
      const options: { text: string; correct: boolean }[] = [];
      while (i + 1 < lines.length && /^\(\s*[xX]?\s*\)\s+/.test(lines[i + 1].trim())) {
        const option = lines[++i].trim();
        options.push({ correct: /^\(\s*[xX]\s*\)/.test(option), text: option.replace(/^\(\s*[xX]?\s*\)\s+/, "") });
      }
      if (options.some((option) => option.correct)) current().blocks.push({ type: "choice", id, question: prompt, options });
      else paragraph.push(raw.trimEnd());
      continue;
    }

    paragraph.push(raw.trimEnd());
  }
  flush();

  // Drop an empty untitled lead-in when the lesson starts with a section.
  return sections.filter((section, index) => index > 0 || section.blocks.length > 0 || sections.length === 1);
}

/** "Which device? = switch | a switch" → ["Which device?", "switch | a switch"]. */
function splitAnswer(text: string): [string, string | null] {
  const at = text.lastIndexOf(" = ");
  if (at < 0) return [text.trim(), null];
  return [text.slice(0, at).trim(), text.slice(at + 3)];
}

/**
 * The form typed answers are compared in: lower case, no trailing full stop, and list
 * separators treated alike, so "1,6,11", "1, 6, 11", "1 6 11" and "1, 6 and 11" all match.
 */
export function normaliseAnswer(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[.!]+$/, "")
    .replace(/\s*(?:,|;|&|\band\b)\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Glossary full names, longest first, each with its acronym: "port address translation" → "pat". */
let fullNames: [RegExp, string][] | null = null;

/**
 * A looser form of an answer, for comparing typed answers: an acronym in the glossary and its
 * full name are the same ("PAT" / "port address translation"), as are hyphens and spaces,
 * singular and plural, with or without "a"/"the" in front or "port(s)" at the end ("DS" / "DS ports").
 */
export function canonicalAnswer(value: string) {
  // A MAC address in any notation (0000.0c07.ac01, 00:00:0c:07:ac:01, 00-00-0C-07-AC-01) is the same address.
  const mac = value.trim().toLowerCase();
  if (/^(?:[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}|(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}|[0-9a-f]{12})$/.test(mac)) return mac.replace(/[.:-]/g, "");
  fullNames ??= GLOSSARY.filter((entry) => entry.full && entry.term === entry.term.toUpperCase())
    .map((entry): [string, string] => [normaliseAnswer(entry.full!.replace(/\s*\(.*?\)/g, "")).replace(/-/g, " "), entry.term.toLowerCase()])
    .sort((a, b) => b[0].length - a[0].length)
    .map(([full, term]) => [new RegExp(`\\b${full.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}\\b`, "g"), term]);
  let text = normaliseAnswer(value).replace(/-/g, " ");
  for (const [full, term] of fullNames) text = text.replace(full, term);
  return text
    .replace(/^(?:a|an|the) /, "")
    .replace(/ ports?$/, "")
    .split(" ")
    .map((word) => (word.length >= 4 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word))
    .join(" ");
}

export function isShortAnswerCorrect(block: Extract<Block, { type: "short" }>, value: string) {
  const given = normaliseAnswer(value);
  if (!given.length) return false;
  if (block.answers.some((answer) => normaliseAnswer(answer) === given)) return true;
  const loose = canonicalAnswer(value);
  if (block.answers.some((answer) => canonicalAnswer(answer) === loose)) return true;
  // Extra words the question itself uses don't make an answer wrong: for "Which DHCP offer
  // does a client accept? = first", "first offer" and "the first DHCP offer" are right too.
  const questionWords = new Set(canonicalAnswer(block.question.replace(/[?:"'()]/g, " ")).split(" "));
  return block.answers.some((answer) => {
    const want = canonicalAnswer(answer).split(" ").filter(Boolean);
    if (!want.length) return false;
    const keep = new Set(want);
    const trimmed = loose.split(" ").filter((word) => word && (keep.has(word) || !questionWords.has(word)));
    return trimmed.join(" ") === want.join(" ");
  });
}

export function lessonQuestions(sections: Section[]): QuestionBlock[] {
  return sections.flatMap((section) => section.blocks.filter((block): block is QuestionBlock => block.type === "short" || block.type === "choice"));
}

export function referencedTasks(sections: { blocks: { type: string; index?: number }[] }[]) {
  return new Set(sections.flatMap((section) => section.blocks.flatMap((block) => (block.type === "task" && block.index !== undefined ? [block.index] : []))));
}

/** Lesson lab settings stored on the lesson (labTasks is a JSON list of task numbers, 1-based). */
export function parseLabTasks(value: string | null | undefined, taskCount: number): number[] {
  const all = Array.from({ length: taskCount }, (_, index) => index);
  if (!value) return all;
  try {
    const list = JSON.parse(value);
    if (!Array.isArray(list)) return all;
    const picked = [...new Set(list.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= taskCount).map((n) => n - 1))].sort((a, b) => a - b);
    return picked.length ? picked : all;
  } catch {
    return all;
  }
}

/* ---------- What students receive ----------
 * Answers, correct options and correction text never leave the server. The
 * browser gets the questions and a placeholder for each correction; checking an
 * answer or revealing a correction is an API call that re-reads the lesson.
 */

export type PublicBlock =
  | Exclude<Block, { type: "short" | "choice" | "correction" }>
  /** guide: the expected answer's shape, one "_" per character and a space between words. */
  | { type: "short"; id: string; question: string; gloss: string[]; guide: string }
  | { type: "choice"; id: string; question: string; options: string[]; gloss: string[] }
  | { type: "correction"; id: string; label: string };

/** Words that say nothing about an answer, so they are ignored when comparing texts. */
const FILLER = new Set(
  "a an the it its is are was be been to of in on at by for from with as and or but not no so if then than that this these those which what when where why how who does do did can could should would will may must such each every any all both one only also into out over under up down your you their they there here".split(" ")
);

/** Lower-case word stems ("broadcasting", "broadcasts" → "broadcast"), for comparing texts. */
const stemsOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9+]+/)
    .filter(Boolean)
    .map((word) => (word.length > 4 ? word.replace(/(?:ing|ed|es|s|d)$/, "") : word));

const namesOf = (entry: GlossaryEntry) => [entry.term, ...(entry.also ?? []), ...(entry.full ? [entry.full.replace(/\s*\(.*?\)/g, "")] : [])];

/**
 * The glossary terms in a question that may get a popup. A term is left out when its popup
 * would use any meaningful word of an answer that the question doesn't already contain, or
 * names a glossary term that is in the answer, so a popup can never give the answer away.
 */
export function safeQuestionGlossary(question: string, answers: string[]) {
  const asked = glossaryTermsIn(question);
  const inQuestion = new Set(stemsOf(question));
  const answerStems = new Set(answers.flatMap((answer) => stemsOf(answer)).filter((stem) => !FILLER.has(stem) && !inQuestion.has(stem)));
  const answerEntries = answers.flatMap((answer) => glossaryTermsIn(answer)).filter((entry) => !asked.includes(entry));
  return asked
    .filter((entry) => {
      if (answerEntries.includes(entry)) return false;
      // The popup's text, with any acronyms in it spelled out too ("OS" also reads "operating system").
      const popup = [entry.full ?? "", entry.def, ...glossaryTermsIn(entry.def).flatMap(namesOf)].join(" ");
      const popupStems = new Set(stemsOf(popup));
      if ([...answerStems].some((stem) => popupStems.has(stem))) return false;
      // ...or that contains a whole answer, even one made of words from the question.
      const popupText = ` ${stemsOf(popup).join(" ")} `;
      if (answers.some((answer) => stemsOf(answer).some((stem) => !FILLER.has(stem)) && popupText.includes(` ${stemsOf(answer).join(" ")} `))) return false;
      return !answerEntries.some((other) => namesOf(other).some((name) => stemsOf(name).every((stem) => popupStems.has(stem))));
    })
    .map((entry) => entry.term);
}

/**
 * The shape of an answer for the typing guide: "ipv6 unicast-routing" gives "____ ________________".
 * Only the first (main) answer is used; the other accepted forms are still marked correct.
 */
export function answerGuide(answer: string) {
  return answer.trim().replace(/\s+/g, " ").replace(/\S/g, "_");
}

export type PublicSection = { title: string | null; blocks: PublicBlock[] };

export function publicSections(sections: Section[]): PublicSection[] {
  return sections.map((section) => ({
    title: section.title,
    blocks: section.blocks.map((block): PublicBlock => {
      if (block.type === "short")
        return { type: "short", id: block.id, question: block.question, gloss: safeQuestionGlossary(block.question, block.answers), guide: answerGuide(block.answers[0] ?? "") };
      if (block.type === "choice")
        return {
          type: "choice",
          id: block.id,
          question: block.question,
          options: block.options.map((option) => option.text),
          gloss: safeQuestionGlossary(block.question, block.options.filter((option) => option.correct).map((option) => option.text)),
        };
      if (block.type === "correction") return { type: "correction", id: block.id, label: block.label };
      return block;
    }),
  }));
}

export type LessonFormat = "plain" | "rich";

export const lessonFormat = (value: string | null | undefined): LessonFormat => (value === "rich" ? "rich" : "plain");

/** Server-side check of one knowledge-check answer. */
export function checkLessonAnswer(content: string, questionId: string, value: string): boolean | null {
  for (const block of parseLesson(content).flatMap((section) => section.blocks)) {
    if (block.type === "short" && block.id === questionId) return isShortAnswerCorrect(block, value);
    if (block.type === "choice" && block.id === questionId) return block.options.some((option) => option.correct && option.text === value);
  }
  return null;
}

export function lessonCorrection(content: string, correctionId: string): string | null {
  for (const block of parseLesson(content).flatMap((section) => section.blocks)) {
    if (block.type === "correction" && block.id === correctionId) return block.text;
  }
  return null;
}

export type ClientLesson = {
  id: string;
  title: string;
  description: string | null;
  position: number;
  format: LessonFormat;
  /** Plain lessons only: shown exactly as before. */
  content?: string;
  /** Rich lessons only: content without answers or solutions. */
  sections?: PublicSection[];
  labId: string | null;
  labObjectives: string | null;
  labTasks: string | null;
};

type StoredLesson = {
  id: string;
  title: string;
  description: string | null;
  content: string;
  position: number;
  contentFormat?: string | null;
  labId?: string | null;
  labObjectives?: string | null;
  labTasks?: string | null;
};

/** Shape a database lesson for the browser. */
export function toClientLesson(lesson: StoredLesson): ClientLesson {
  const format = lessonFormat(lesson.contentFormat);
  return {
    id: lesson.id,
    title: lesson.title,
    description: lesson.description,
    position: lesson.position,
    format,
    ...(format === "rich" ? { sections: publicSections(parseLesson(lesson.content)) } : { content: lesson.content }),
    labId: lesson.labId ?? null,
    labObjectives: lesson.labObjectives ?? null,
    labTasks: lesson.labTasks ?? null,
  };
}

/** Every knowledge-check id in a lesson (used to validate saved progress). */
export function questionIds(content: string) {
  return lessonQuestions(parseLesson(content)).map((question) => question.id);
}
