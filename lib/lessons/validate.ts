import { isDrillName } from "@/lib/drills/questions";
import { interactiveError } from "@/lib/interactive";

/**
 * Strict checks for lesson content written by people or AI tools.
 *
 * parseLesson() never fails: anything it doesn't recognise becomes plain text,
 * which is right for students but hides mistakes. A question with its answer on
 * the next line silently disappears; options written as "- (x) …" become a bullet
 * list that shows the answer. lintLesson() finds those mistakes, with line numbers,
 * before content is saved.
 */

export type LessonIssue = { line: number; level: "error" | "warning"; message: string };

export type LintOptions = {
  /** Task count of the lesson's lab, or null when the lesson has no lab. */
  labTaskCount: number | null;
  /** 1-based task numbers the lesson uses; null = every task. */
  labTasks?: number[] | null;
};

const QUESTION = /^\?\s+(.*)$/;
const FIXED_ID = /^\[([a-z][a-z0-9-]{0,39})\]\s+(.+)$/;
const OPTION = /^\(\s*([xX]?)\s*\)\s+\S/;
const BULLET_OPTION = /^[-*]\s+\(\s*[xX]?\s*\)/;
const KNOWN_FENCES = new Set(["", "cli", "text", "correction", "solution", "walkthrough", "python"]);
const MAX_ANSWER_WORDS = 6;

export function lintLesson(content: string, options: LintOptions): { issues: LessonIssue[]; questionIds: string[]; mediaIds: string[] } {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const issues: LessonIssue[] = [];
  const ids = new Map<string, number>();
  const mediaIds: string[] = [];
  const error = (line: number, message: string) => issues.push({ line, level: "error", message });
  const warn = (line: number, message: string) => issues.push({ line, level: "warning", message });
  let sections = 0;

  for (let i = 0; i < lines.length; i++) {
    const n = i + 1;
    const line = lines[i].trim();

    const fence = line.match(/^```\s*([a-z]*)/i);
    if (fence) {
      if (!KNOWN_FENCES.has(fence[1].toLowerCase())) warn(n, `Unknown code block type "${fence[1]}". Use cli, correction, text, walkthrough or python.`);
      let closed = false;
      for (i++; i < lines.length; i++) {
        if (lines[i].trim().startsWith("```")) {
          closed = true;
          break;
        }
      }
      if (!closed) error(n, "This code block is never closed with ```.");
      continue;
    }

    if (/^##\s+\S/.test(line) && !line.startsWith("###")) sections++;
    if (/^#\s+\S/.test(line)) warn(n, `"# " headings are shown as plain text. Use "## " for sections and "### " for headings.`);

    if (BULLET_OPTION.test(line)) {
      error(n, `Answer options must not start with "- ". Written like this, students see the (x) answer.`);
      continue;
    }
    if (OPTION.test(line)) {
      error(n, "Answer option without a question. Options must directly follow a \"? [id] Question\" line.");
      continue;
    }
    if (/^=\s/.test(line)) {
      error(n, "Answer on its own line. Put it on the question line: \"? [id] Question = answer\".");
      continue;
    }

    const question = line.match(QUESTION);
    if (question) {
      const fixed = question[1].match(FIXED_ID);
      if (!fixed) {
        error(n, 'Question needs a fixed id: "? [unique-id] Question text".');
        continue;
      }
      const [, id, rest] = fixed;
      if (/^q\d+$/.test(id)) error(n, `Question id "${id}" is reserved. Use a descriptive id such as "osi-layers-1".`);
      if (ids.has(id)) error(n, `Question id "${id}" is already used on line ${ids.get(id)}.`);
      else ids.set(id, n);

      const at = rest.lastIndexOf(" = ");
      if (at >= 0) {
        const answers = rest.slice(at + 3).split("|").map((answer) => answer.trim());
        if (!rest.slice(0, at).trim()) error(n, "Question text is empty.");
        if (answers.some((answer) => !answer)) error(n, "An accepted answer is empty (check the | separators).");
        for (const answer of answers) {
          if (answer.split(/\s+/).length > MAX_ANSWER_WORDS) {
            error(n, `Short answer "${answer.slice(0, 40)}…" is too long to type exactly. Keep answers to ${MAX_ANSWER_WORDS} words or fewer, or use multiple choice.`);
          }
        }
        continue;
      }

      // Multiple choice: options must follow on the very next lines.
      let count = 0;
      let correct = 0;
      while (i + 1 < lines.length && OPTION.test(lines[i + 1].trim())) {
        i++;
        count++;
        if (/^\(\s*[xX]\s*\)/.test(lines[i].trim())) correct++;
      }
      const next = lines[i + 1]?.trim() ?? "";
      if (count === 0) {
        if (/^=\s/.test(next)) {
          error(n + 1, "Answer on its own line. Put it on the question line: \"? [id] Question = answer\".");
          i++;
        }
        else if (BULLET_OPTION.test(next)) error(n, 'Options must be written "(x) text" / "( ) text" with no "- " in front.');
        else error(n, 'Question has no answer. Add " = answer" to the line, or options "(x)" / "( )" on the next lines.');
      } else {
        if (count < 2) error(n, "Multiple choice needs at least two options.");
        if (correct !== 1) error(n, `Multiple choice needs exactly one (x); this one has ${correct}.`);
      }
      continue;
    }

    const task = line.match(/^\[task\s+(\d+)\]$/i);
    if (task) {
      const number = Number(task[1]);
      if (options.labTaskCount === null) error(n, `[task ${number}] is used but the lesson has no lab.`);
      else if (number < 1 || number > options.labTaskCount) error(n, `[task ${number}] doesn't exist; the lab has ${options.labTaskCount} tasks.`);
      else if (options.labTasks && !options.labTasks.includes(number)) error(n, `[task ${number}] isn't one of this lesson's lab tasks (${options.labTasks.join(", ")}).`);
      continue;
    }

    if (/^\[drill\b/i.test(line)) {
      const drill = line.match(/^\[drill\s+([a-z0-9-]+(?:\s*,\s*[a-z0-9-]+)*)(?:\s+(\d+))?\]$/i);
      if (!drill) error(n, 'Drill must look like "[drill mask, subnet-facts 5]".');
      else {
        for (const name of drill[1].split(",").map((item) => item.trim().toLowerCase())) {
          if (!isDrillName(name)) error(n, `Unknown drill type "${name}".`);
        }
        if (drill[2] && (Number(drill[2]) < 1 || Number(drill[2]) > 20)) error(n, "A drill's goal must be between 1 and 20 correct answers.");
      }
      continue;
    }

    if (/^\[interactive\b/i.test(line)) {
      const problem = interactiveError(line);
      if (problem) error(n, problem);
      continue;
    }

    if (line.startsWith("![")) {
      const image = line.match(/^!\[[^\]]*\]\(([^)\s]+)\)$/);
      if (!image) error(n, 'Image must be on its own line: "![caption](/media/ID)".');
      else if (/^\/media\/[A-Za-z0-9_-]+$/.test(image[1])) mediaIds.push(image[1].slice(7));
      else if (!/^https:\/\//.test(image[1])) error(n, "Images must use an uploaded /media/… address.");
      continue;
    }

    if (/\[Diagram:/i.test(line)) warn(n, "Diagram placeholder: students see this text until you replace it with an uploaded image.");
  }

  if (sections === 0) error(1, 'The lesson needs at least one "## " section.');
  return { issues, questionIds: [...ids.keys()], mediaIds };
}
