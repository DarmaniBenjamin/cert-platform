import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { io } from "next/cache";
import { getStudent } from "@/lib/student-auth";
import { courseCompletion, issueCertificate } from "@/lib/certificates";
import { StudentFrame } from "@/components/student/student-frame";

export const instant = false;

/** How many open lessons to list before "and N more": a long course shouldn't scroll forever. */
const SHOW_LESSONS = 6;

/**
 * A course's certificate: issued here the first time every lesson is done and every module quiz
 * is passed, then this page sends the student to it. Until then it shows exactly what's left.
 */
export default async function CourseCertificatePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await io();
  const student = await getStudent();
  if (!student) redirect(`/login?next=${encodeURIComponent(`/courses/${slug}/certificate`)}`);

  const progress = await courseCompletion(student.id, slug);
  if (!progress) notFound();
  if (progress.complete) {
    const certificate = await issueCertificate(student.id, progress.course.id, student.name);
    redirect(`/certificates/${certificate.id}`);
  }

  const { course, total, remaining } = progress;
  const steps = total.lessons + total.quizzes;
  const left = remaining.lessons.length + remaining.quizzes.length;
  const percent = steps ? Math.round(((steps - left) / steps) * 100) : 0;
  const more = remaining.lessons.length - SHOW_LESSONS;

  return (
    <StudentFrame>
      <div className="mx-auto max-w-2xl">
        <Link href={`/courses/${slug}/learn`} className="text-sm text-muted transition hover:text-emerald-500">
          ← Back to the course
        </Link>
        <p className="mt-8 kicker">Certificate of completion</p>
        <h1 className="mt-3 text-3xl sm:text-4xl">{course.fullName}</h1>
        <p className="mt-4 text-[0.9375rem] leading-7 text-muted">
          Your certificate is issued the moment every lesson is complete and every module quiz is passed. You have{" "}
          <strong className="text-foreground">{left}</strong> step{left === 1 ? "" : "s"} to go.
        </p>

        <div className="mt-6 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-sm bg-surface-secondary">
            <div className="grow-bar h-full bg-emerald-500" style={{ width: `${percent}%` }} />
          </div>
          <span className="shrink-0 font-mono text-xs text-muted">{percent}%</span>
        </div>

        {remaining.lessons.length > 0 && (
          <section className="mt-10">
            <h2 className="text-lg font-semibold">
              Lessons to finish <span className="font-mono text-xs font-normal text-muted">({remaining.lessons.length})</span>
            </h2>
            <ul className="mt-3 divide-y divide-border rounded-lg border border-border bg-surface">
              {remaining.lessons.slice(0, SHOW_LESSONS).map((lesson) => (
                <li key={lesson.href}>
                  <Link href={lesson.href} className="flex items-center gap-3 px-4 py-3 text-sm transition hover:text-emerald-600 dark:hover:text-emerald-400">
                    <span className="w-9 shrink-0 font-mono text-xs text-muted">{lesson.number}</span>
                    <span className="min-w-0 flex-1">{lesson.title}</span>
                    <span aria-hidden>→</span>
                  </Link>
                </li>
              ))}
            </ul>
            {more > 0 && (
              <p className="mt-2 text-xs text-muted">
                and {more} more. <Link href={`/courses/${slug}/learn`} className="text-link">Open the course</Link> to keep going in order.
              </p>
            )}
          </section>
        )}

        {remaining.quizzes.length > 0 && (
          <section className="mt-10">
            <h2 className="text-lg font-semibold">
              Module quizzes to pass <span className="font-mono text-xs font-normal text-muted">({remaining.quizzes.length})</span>
            </h2>
            <ul className="mt-3 divide-y divide-border rounded-lg border border-border bg-surface">
              {remaining.quizzes.map((quiz) => (
                <li key={quiz.href}>
                  <Link href={quiz.href} className="flex items-center gap-3 px-4 py-3 text-sm transition hover:text-emerald-600 dark:hover:text-emerald-400">
                    <span className="min-w-0 flex-1">
                      {quiz.module}
                      <span className="mt-0.5 block text-xs text-muted">{quiz.best === null ? "Not tried yet" : `Best so far ${quiz.best}%`}</span>
                    </span>
                    <span aria-hidden>→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </StudentFrame>
  );
}
