import "server-only";
import { prisma } from "@/lib/prisma";

/** A lesson to go back to: where it is in the course and a link that opens it. */
export type LessonLink = { id: string; number: string; title: string; module: string; href: string };

/** One lesson the student should review after a quiz, with what they missed in it. */
export type StudyItem = LessonLink & { missed: number; topics: string[] };

/** Where to go after passing: the next module's first lesson, or back to the course when it's the last. */
export type NextStep = { label: string; detail: string; href: string };

export const lessonHref = (slug: string, lessonId: string) => `/courses/${slug}/learn?lesson=${encodeURIComponent(lessonId)}`;

/**
 * The lesson behind each quiz question, keyed by question id. Questions with no lesson (or an
 * unpublished one) are left out: there's nothing to link to.
 */
export async function lessonsForQuestions(slug: string, questionIds: string[]) {
  if (!questionIds.length) return new Map<string, LessonLink & { topic: string }>();
  const rows = await prisma.question.findMany({
    where: { id: { in: questionIds } },
    select: {
      id: true,
      topic: true,
      lesson: { select: { id: true, title: true, position: true, isPublished: true, module: { select: { title: true, position: true } } } },
    },
  });
  const links = new Map<string, LessonLink & { topic: string }>();
  for (const row of rows) {
    const lesson = row.lesson;
    if (!lesson?.isPublished) continue;
    links.set(row.id, {
      id: lesson.id,
      number: `${lesson.module.position}.${lesson.position}`,
      title: lesson.title,
      module: `Module ${lesson.module.position}: ${lesson.module.title}`,
      href: lessonHref(slug, lesson.id),
      topic: row.topic,
    });
  }
  return links;
}

/** Groups the missed questions by lesson, most missed first, then in course order. */
export function studyPlan(missed: (LessonLink & { topic: string })[]): StudyItem[] {
  const byLesson = new Map<string, StudyItem>();
  for (const link of missed) {
    const { topic, ...lesson } = link;
    const item = byLesson.get(lesson.id) ?? { ...lesson, missed: 0, topics: [] };
    item.missed++;
    if (topic && !item.topics.includes(topic)) item.topics.push(topic);
    byLesson.set(lesson.id, item);
  }
  const order = (item: StudyItem) => item.number.split(".").map(Number);
  return [...byLesson.values()].sort((a, b) => b.missed - a.missed || order(a)[0] - order(b)[0] || order(a)[1] - order(b)[1]);
}

/** After passing a module quiz: the first lesson of the next module that has lessons. */
export async function nextAfterModule(slug: string, moduleId: string | null): Promise<NextStep> {
  const back: NextStep = { label: "Continue learning", detail: "Back to your course", href: `/courses/${slug}/learn` };
  if (!moduleId) return back;
  const current = await prisma.module.findUnique({ where: { id: moduleId }, select: { position: true, courseId: true, course: { select: { isFree: true } } } });
  if (!current) return back;
  const next = await prisma.module.findFirst({
    where: { courseId: current.courseId, position: { gt: current.position }, lessons: { some: { isPublished: true } } },
    orderBy: { position: "asc" },
    select: { title: true, position: true, lessons: { where: { isPublished: true }, orderBy: { position: "asc" }, take: 1, select: { id: true, title: true, position: true } } },
  });
  if (!next?.lessons[0]) {
    // The end of a free course leads on to the full courses; the end of a full course, to its practice exams.
    if (current.course.isFree) return { label: "Get your certificate", detail: "You've finished the last module: your certificate is ready", href: `/courses/${slug}/certificate` };
    return { label: "Continue", detail: "That was the last module: next, put it all together in the practice exams", href: "/dashboard/exams" };
  }
  return {
    label: "Continue",
    detail: `Module ${next.position}: ${next.title} · Lesson ${next.position}.${next.lessons[0].position} ${next.lessons[0].title}`,
    href: lessonHref(slug, next.lessons[0].id),
  };
}
