import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guardModule } from "@/lib/billing/access";
import { getStudent } from "@/lib/student-auth";
import {
  drawQuestions,
  grade,
  gradableSelect,
  isUsable,
  parseWeights,
  presentQuestion,
  safeJson,
  shuffle,
  toGradable,
  validAnswer,
  type GradableQuestion,
} from "@/lib/assessments/exam";
import { cleanLabState, drawLabs, examLabPool, gradeLabs, presentLab, type LabResult } from "@/lib/assessments/exam-labs";
import type { LabSnapshot } from "@/lib/netsim/lab";
import { lessonsForQuestions, nextAfterModule, studyPlan } from "@/lib/assessments/study";
import { examVerdict, type VerdictLesson } from "@/lib/assessments/verdict";

type RouteParams = {
  params: Promise<{ slug: string; assessmentId: string }>;
};

/** Answers sent a little after the deadline (slow network, auto-submit) are still accepted. */
const GRACE_MS = 60_000;
/** Exam simulator: leaving the exam this many times ends it, like a proctor would. */
const MAX_STRIKES = 3;

async function getAssessment(slug: string, assessmentId: string) {
  return prisma.assessment.findFirst({
    where: { id: assessmentId, isPublished: true, course: { slug, isPublished: true } },
    select: {
      id: true,
      title: true,
      description: true,
      type: true,
      passingScore: true,
      questionCount: true,
      shuffleQuestions: true,
      shuffleAnswers: true,
      timeLimitMinutes: true,
      domainWeights: true,
      examLabs: true,
      labCount: true,
      mode: true,
      courseId: true,
      moduleId: true,
      module: { select: { freeInTrial: true } },
      course: { select: { isFree: true } },
      questions: { orderBy: { position: "asc" }, select: { question: { select: gradableSelect } } },
    },
  });
}
type LoadedAssessment = NonNullable<Awaited<ReturnType<typeof getAssessment>>>;

const isExam = (assessment: LoadedAssessment) => assessment.type === "MOCK";
/** The exam simulator: one way only, like the real exam, with a booking verdict at the end. */
const isReal = (assessment: LoadedAssessment) => isExam(assessment) && assessment.mode === "real";
/** Mock exams use every question format; module quizzes ask single-answer questions only. */
const pool = (assessment: LoadedAssessment) =>
  assessment.questions.map((item) => toGradable(item.question)).filter((q) => isUsable(q) && (isExam(assessment) || q.kind === "single"));
const present = presentQuestion;

async function domainTitles(courseId: string) {
  const domains = await prisma.certificationObjective.findMany({
    where: { courseId, code: { endsWith: ".0" } },
    select: { code: true, title: true },
  });
  return Object.fromEntries(domains.map((d) => [d.code, d.title]));
}

function meta(assessment: LoadedAssessment, available: number) {
  return {
    id: assessment.id,
    title: assessment.title,
    description: assessment.description,
    type: assessment.type,
    passingScore: assessment.passingScore,
    questionCount: Math.min(assessment.questionCount, available),
    timeLimitMinutes: assessment.timeLimitMinutes,
    domainWeights: parseWeights(assessment.domainWeights),
    labCount: isExam(assessment) ? Math.min(assessment.labCount, examLabPool(assessment.examLabs).length) : 0,
    mode: isReal(assessment) ? "real" : "practice",
  };
}

async function load(params: RouteParams["params"]) {
  const { slug, assessmentId } = await params;
  const assessment = await getAssessment(slug, assessmentId);
  if (!assessment) return { error: NextResponse.json({ error: "Assessment not found." }, { status: 404 }) };
  // Module quizzes follow their module; course-wide exams need the full plan.
  const locked = await guardModule({ freeInTrial: assessment.module?.freeInTrial ?? false, course: assessment.course });
  if (locked) return { error: locked };
  const questions = pool(assessment);
  if (!questions.length) return { error: NextResponse.json({ error: "This assessment does not have any questions yet." }, { status: 422 }) };
  return { assessment, questions };
}

/* ---------------- mock exam sittings ---------------- */

type Session = { id: string; questionIds: string; answers: string; flagged: string; labIds: string; labState: string; reached: number; strikes: number; startedAt: Date; expiresAt: Date | null };

function sessionView(session: Session, questions: GradableQuestion[], shuffleAnswers: boolean) {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const ids = safeJson<string[]>(session.questionIds, []).filter((id) => byId.has(id));
  return {
    id: session.id,
    questions: ids.map((id) => present(byId.get(id)!, session.id, shuffleAnswers)),
    answers: safeJson<Record<string, string>>(session.answers, {}),
    flagged: safeJson<string[]>(session.flagged, []),
    labs: examLabPool(session.labIds).map(presentLab),
    labState: safeJson<Record<string, LabSnapshot>>(session.labState, {}),
    reached: session.reached,
    strikes: session.strikes,
    startedAt: session.startedAt.toISOString(),
    expiresAt: session.expiresAt?.toISOString() ?? null,
    serverNow: new Date().toISOString(),
  };
}

/** Keeps only answers for questions in the sitting, made of that question's own options. */
function cleanAnswers(raw: unknown, questions: GradableQuestion[], ids: string[], seed: string) {
  const answers: Record<string, string> = {};
  if (!raw || typeof raw !== "object") return answers;
  const byId = new Map(questions.map((q) => [q.id, q]));
  for (const id of ids) {
    const answer = (raw as Record<string, unknown>)[id];
    const question = byId.get(id);
    if (typeof answer === "string" && answer.length <= 4000 && question && answer && validAnswer(question, answer, seed)) answers[id] = answer;
  }
  return answers;
}

/** Questions and lab tasks together: every correct answer and every completed lab task is one mark. */
function combine(graded: ReturnType<typeof grade>, labs: LabResult[]) {
  const domains = new Map(graded.domainScores.map((d) => [d.code, { correct: d.correct, total: d.total }]));
  let correct = graded.correctCount;
  let total = graded.totalQuestions;
  for (const lab of labs) {
    const done = lab.tasks.filter((task) => task.passed).length;
    correct += done;
    total += lab.tasks.length;
    const entry = domains.get(lab.domain) ?? { correct: 0, total: 0 };
    entry.correct += done;
    entry.total += lab.tasks.length;
    domains.set(lab.domain, entry);
  }
  return {
    ...graded,
    correctCount: correct,
    totalQuestions: total,
    score: total ? Math.round((correct / total) * 100) : 0,
    domainScores: [...domains].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([code, value]) => ({ code, ...value })),
    labResults: labs,
  };
}

async function finishSession(
  session: Session & { studentId: string },
  assessment: LoadedAssessment,
  questions: GradableQuestion[],
  answers: Record<string, string>,
  labState: Record<string, LabSnapshot> = safeJson(session.labState, {}),
  proctor: { strikes: number; endedBy: string | null } | null = null,
  flagged: string[] | null = null
) {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const sitting = safeJson<string[]>(session.questionIds, []).map((id) => byId.get(id)).filter((q): q is GradableQuestion => !!q);
  const labIds = safeJson<string[]>(session.labIds, []);
  const graded = combine(grade(sitting, answers, session.id), gradeLabs(labIds, labState));
  const passed = graded.score >= assessment.passingScore;
  const attempt = await prisma.$transaction(async (tx) => {
    // Only one request can close a sitting.
    const closed = await tx.examSession.updateMany({
      where: { id: session.id, submittedAt: null },
      data: { submittedAt: new Date(), answers: JSON.stringify(answers), labState: JSON.stringify(labState), ...(flagged ? { flagged: JSON.stringify(flagged) } : {}), ...(proctor ?? {}) },
    });
    if (!closed.count) return null;
    const created = await tx.assessmentAttempt.create({
      data: {
        studentId: session.studentId,
        assessmentId: assessment.id,
        score: graded.score,
        passed,
        total: graded.totalQuestions,
        correct: graded.correctCount,
        domainScores: JSON.stringify(graded.domainScores),
      },
      select: { id: true },
    });
    await tx.examSession.update({ where: { id: session.id }, data: { attemptId: created.id } });
    return created;
  });
  return { attempt, graded, passed };
}

/**
 * When the clock ran out: the score on what was actually answered (questions answered plus the
 * tasks of labs that were started), and how many questions and labs were never reached.
 */
function timeoutFacts(
  session: { expiresAt: Date | null },
  ids: string[],
  labIds: string[],
  answers: Record<string, string>,
  labState: Record<string, unknown>,
  graded: ReturnType<typeof combine>
) {
  if (!session.expiresAt || Date.now() < session.expiresAt.getTime() - 5_000) return null;
  const answered = new Set(ids.filter((id) => answers[id]));
  const touched = new Set(labIds.filter((id) => labState[id]));
  const questionsLeft = ids.length - answered.size;
  const labsLeft = labIds.length - touched.size;
  if (!questionsLeft && !labsLeft) return null;
  let correct = graded.results.filter((item) => answered.has(item.questionId) && item.isCorrect).length;
  let total = answered.size;
  for (const lab of graded.labResults) {
    if (!touched.has(lab.labId)) continue;
    correct += lab.tasks.filter((task) => task.passed).length;
    total += lab.tasks.length;
  }
  return { answeredScore: total ? Math.round((correct / total) * 100) : 0, questionsLeft, labsLeft };
}

/** The simulator's verdict for a finished sitting: pass or fail, when to book, and what to work on. */
async function simulatorVerdict(
  slug: string,
  studentId: string,
  assessment: LoadedAssessment,
  attemptId: string,
  graded: ReturnType<typeof combine>,
  timeout: { answeredScore: number; questionsLeft: number; labsLeft: number } | null
) {
  const weights = parseWeights(assessment.domainWeights) ?? {};
  const weightTotal = Object.values(weights).reduce((a, b) => a + b, 0) || 1;
  const titles = await domainTitles(assessment.courseId);
  const previous = await prisma.assessmentAttempt.findMany({
    where: { studentId, assessmentId: assessment.id, id: { not: attemptId } },
    orderBy: { createdAt: "asc" },
    select: { score: true },
  });
  // The lessons behind the missed questions, grouped by exam domain.
  const missed = graded.results.filter((item) => !item.isCorrect);
  const lessons = await lessonsForQuestions(slug, missed.map((item) => item.questionId));
  const lessonsByDomain: Record<string, VerdictLesson[]> = {};
  for (const item of missed) {
    const lesson = lessons.get(item.questionId);
    if (!lesson || !item.domain) continue;
    const list = (lessonsByDomain[item.domain] ??= []);
    const found = list.find((entry) => entry.href === lesson.href);
    if (found) found.missed++;
    else list.push({ title: lesson.title, number: lesson.number, href: lesson.href, missed: 1 });
  }
  for (const list of Object.values(lessonsByDomain)) list.sort((a, b) => b.missed - a.missed);
  const labTasks = graded.labResults.flatMap((lab) => lab.tasks);
  return examVerdict({
    score: graded.score,
    passingScore: assessment.passingScore,
    domains: graded.domainScores.map((d) => ({ ...d, title: titles[d.code] ?? d.code, weight: Math.round(((weights[d.code] ?? 0) / weightTotal) * 100) })),
    // Sittings ended almost straight away (under 10%: below guessing) aren't real attempts.
    previous: previous.map((attempt) => attempt.score).filter((score) => score >= 10),
    timeout,
    lessonsByDomain,
    labs: { done: labTasks.filter((task) => task.passed).length, total: labTasks.length },
  });
}

async function openSession(studentId: string, assessment: LoadedAssessment, questions: GradableQuestion[]) {
  const sessions = await prisma.examSession.findMany({
    where: { studentId, assessmentId: assessment.id, submittedAt: null },
    orderBy: { startedAt: "desc" },
  });
  let current: (typeof sessions)[number] | null = null;
  for (const session of sessions) {
    const expired = session.expiresAt && session.expiresAt.getTime() + GRACE_MS < Date.now();
    if (expired || current) {
      // Time ran out while the student was away: it's marked with the answers saved before then.
      await finishSession(session, assessment, questions, safeJson(session.answers, {}));
    } else current = session;
  }
  return current;
}

/* ---------------- routes ---------------- */

export async function GET(_: Request, { params }: RouteParams) {
  try {
    const loaded = await load(params);
    if ("error" in loaded) return loaded.error;
    const { assessment, questions } = loaded;

    if (isExam(assessment)) {
      const student = await getStudent();
      if (!student) return NextResponse.json({ error: "Sign in to take a mock exam." }, { status: 401 });
      const session = await openSession(student.id, assessment, questions);
      return NextResponse.json({
        assessment: meta(assessment, questions.length),
        domains: await domainTitles(assessment.courseId),
        session: session ? sessionView(session, questions, assessment.shuffleAnswers) : null,
      });
    }

    // Quizzes: a fresh draw each time the page opens.
    const drawn = assessment.shuffleQuestions ? shuffle(questions) : questions;
    const seed = `${assessment.id}:${Date.now()}`;
    return NextResponse.json({
      assessment: {
        ...meta(assessment, questions.length),
        questions: drawn.slice(0, assessment.questionCount).map((q) => present(q, seed, assessment.shuffleAnswers)),
      },
    });
  } catch (error) {
    console.error("Assessment loading error:", error);
    return NextResponse.json({ error: "Unable to load assessment." }, { status: 500 });
  }
}

/**
 * Quizzes: { answers: [{ questionId, optionId }] } → graded result.
 * Mock exams: { action: "start" } | { action: "save", sessionId, answers, flagged } | { action: "submit", sessionId, answers, flagged }.
 */
export async function POST(request: Request, { params }: RouteParams) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    const loaded = await load(params);
    if ("error" in loaded) return loaded.error;
    const { assessment, questions } = loaded;
    const student = await getStudent();

    if (isExam(assessment)) return examAction((await params).slug, body, student?.id ?? null, assessment, questions);

    if (!Array.isArray(body.answers)) return NextResponse.json({ error: "Invalid answers submitted." }, { status: 400 });
    const byId = new Map(questions.map((q) => [q.id, q]));
    const submitted = new Map<string, string>();
    for (const answer of body.answers) {
      if (!answer || typeof answer.questionId !== "string" || typeof answer.optionId !== "string" || submitted.has(answer.questionId) || !byId.has(answer.questionId)) {
        return NextResponse.json({ error: "Invalid answer format." }, { status: 400 });
      }
      if (!byId.get(answer.questionId)!.options.some((o) => o.id === answer.optionId)) {
        return NextResponse.json({ error: "An answer option does not belong to its question." }, { status: 400 });
      }
      submitted.set(answer.questionId, answer.optionId);
    }
    const expected = Math.min(assessment.questionCount, questions.length);
    if (submitted.size !== expected) return NextResponse.json({ error: "Please answer every question." }, { status: 400 });

    const graded = grade([...submitted.keys()].map((id) => byId.get(id)!), Object.fromEntries(submitted));
    const passed = graded.score >= assessment.passingScore;
    if (student) {
      await prisma.assessmentAttempt.create({
        data: { studentId: student.id, assessmentId: assessment.id, score: graded.score, passed, total: graded.totalQuestions, correct: graded.correctCount },
      });
    }
    // Each question links back to its lesson; a fail also gets a study plan grouped by lesson, and a
    // pass gets the next place to carry on learning.
    const { slug } = await params;
    const lessons = await lessonsForQuestions(slug, graded.results.map((item) => item.questionId));
    const missed = graded.results.filter((item) => !item.isCorrect).flatMap((item) => lessons.get(item.questionId) ?? []);
    return NextResponse.json({
      result: {
        ...graded,
        results: graded.results.map((item) => ({ ...item, lesson: lessons.get(item.questionId) ?? null })),
        passingScore: assessment.passingScore,
        passed,
        study: studyPlan(missed),
        next: passed ? await nextAfterModule(slug, assessment.moduleId) : null,
      },
    });
  } catch (error) {
    console.error("Assessment submission error:", error);
    return NextResponse.json({ error: "Unable to grade this assessment. Please try again." }, { status: 500 });
  }
}

/**
 * One sitting's items. Practice exams: questionCount questions plus labCount labs. The simulator
 * works like the real exam, where the item count is fixed and labs come first: questionCount is
 * the total number of items, each sitting draws labCount or labCount − 1 labs (3 or 4 for
 * labCount 4), and questions fill the rest.
 */
function drawSitting(assessment: LoadedAssessment, questions: GradableQuestion[]) {
  const pool = examLabPool(assessment.examLabs);
  const real = isReal(assessment);
  const want = real && assessment.labCount > 1 ? assessment.labCount - (Math.random() < 0.5 ? 1 : 0) : assessment.labCount;
  const labs = drawLabs(pool, Math.min(want, pool.length));
  const questionCount = real ? Math.max(1, assessment.questionCount - labs.length) : assessment.questionCount;
  return {
    questionIds: JSON.stringify(drawQuestions(questions, questionCount, parseWeights(assessment.domainWeights)).map((q) => q.id)),
    labIds: JSON.stringify(labs.map((lab) => lab.id)),
  };
}

async function examAction(slug: string, body: Record<string, unknown>, studentId: string | null, assessment: LoadedAssessment, questions: GradableQuestion[]) {
  if (!studentId) return NextResponse.json({ error: "Sign in to take a mock exam." }, { status: 401 });

  // Past sittings: a list to pick from, and any one of them marked again for review.
  if (body.action === "history") {
    const past = await prisma.examSession.findMany({
      where: { studentId, assessmentId: assessment.id, submittedAt: { not: null } },
      orderBy: { submittedAt: "desc" },
      take: 30,
      select: { id: true, startedAt: true, submittedAt: true, attemptId: true, flagged: true },
    });
    const attempts = await prisma.assessmentAttempt.findMany({
      where: { id: { in: past.map((item) => item.attemptId).filter((id): id is string => !!id) } },
      select: { id: true, score: true, passed: true },
    });
    const byAttempt = new Map(attempts.map((attempt) => [attempt.id, attempt]));
    return NextResponse.json({
      history: past.map((item) => {
        const attempt = item.attemptId ? byAttempt.get(item.attemptId) : undefined;
        return {
          id: item.id,
          submittedAt: item.submittedAt,
          minutes: item.submittedAt ? Math.round((item.submittedAt.getTime() - item.startedAt.getTime()) / 60_000) : null,
          score: attempt?.score ?? null,
          passed: attempt?.passed ?? null,
          flagged: safeJson<string[]>(item.flagged, []).length,
        };
      }),
    });
  }

  if (body.action === "review") {
    if (typeof body.sessionId !== "string") return NextResponse.json({ error: "Invalid exam." }, { status: 400 });
    const past = await prisma.examSession.findFirst({ where: { id: body.sessionId, studentId, assessmentId: assessment.id, submittedAt: { not: null } } });
    if (!past) return NextResponse.json({ error: "That exam wasn't found." }, { status: 404 });
    const byId = new Map(questions.map((q) => [q.id, q]));
    const sitting = safeJson<string[]>(past.questionIds, []).map((id) => byId.get(id)).filter((q): q is GradableQuestion => !!q);
    const graded = combine(grade(sitting, safeJson(past.answers, {}), past.id), gradeLabs(safeJson<string[]>(past.labIds, []), safeJson(past.labState, {})));
    return NextResponse.json({
      result: {
        ...graded,
        passingScore: assessment.passingScore,
        passed: graded.score >= assessment.passingScore,
        flagged: safeJson<string[]>(past.flagged, []).filter((id) => byId.has(id)),
        timeTakenSeconds: Math.round(((past.submittedAt ?? past.startedAt).getTime() - past.startedAt.getTime()) / 1000),
        verdict: null,
        proctor: isReal(assessment) ? { strikes: past.strikes, endedByProctor: past.endedBy === "proctor" } : null,
        submittedAt: past.submittedAt,
      },
    });
  }

  if (body.action === "start") {
    const existing = await openSession(studentId, assessment, questions);
    const session =
      existing ??
      (await prisma.examSession.create({
        data: {
          studentId,
          assessmentId: assessment.id,
          ...drawSitting(assessment, questions),
          expiresAt: assessment.timeLimitMinutes ? new Date(Date.now() + assessment.timeLimitMinutes * 60_000) : null,
        },
      }));
    return NextResponse.json({ session: sessionView(session, questions, assessment.shuffleAnswers) });
  }

  if (body.action !== "save" && body.action !== "submit") return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  if (typeof body.sessionId !== "string") return NextResponse.json({ error: "Invalid exam." }, { status: 400 });
  const session = await prisma.examSession.findFirst({ where: { id: body.sessionId, studentId, assessmentId: assessment.id } });
  if (!session) return NextResponse.json({ error: "This exam wasn't found. Reload the page." }, { status: 404 });
  if (session.submittedAt) return NextResponse.json({ error: "This exam has already been submitted.", submitted: true }, { status: 409 });

  const ids = safeJson<string[]>(session.questionIds, []);
  const late = session.expiresAt ? Date.now() > session.expiresAt.getTime() + GRACE_MS : false;
  // After the deadline only what was saved in time counts.
  const answers = late ? safeJson<Record<string, string>>(session.answers, {}) : cleanAnswers(body.answers, questions, ids, session.id);
  // Flags never let you go back in the simulator; they mark questions to look at in the review.
  const flagged = Array.isArray(body.flagged) ? (body.flagged as unknown[]).filter((id): id is string => typeof id === "string" && ids.includes(id)) : [];
  // Lab work: only for this sitting's labs; after the deadline only what was saved in time counts.
  const labIds = safeJson<string[]>(session.labIds, []);
  const saved = safeJson<Record<string, LabSnapshot>>(session.labState, {});
  const labState = late || body.labState === undefined ? saved : { ...saved, ...cleanLabState(body.labState, labIds) };
  // The simulator is one way only: what was handed in before the furthest point reached is final.
  let reached = session.reached;
  // Times the student left the exam: they only go up, and the third ends the sitting.
  const strikes = isReal(assessment) ? Math.max(session.strikes, typeof body.strikes === "number" && Number.isFinite(body.strikes) ? Math.min(MAX_STRIKES, Math.floor(body.strikes)) : 0) : 0;
  if (isReal(assessment)) {
    const total = ids.length + labIds.length;
    const asked = typeof body.reached === "number" && Number.isFinite(body.reached) ? Math.floor(body.reached) : reached;
    const before = session.reached;
    if (!late) reached = Math.max(before, Math.min(asked, total - 1));
    const savedAnswers = safeJson<Record<string, string>>(session.answers, {});
    // Simulator order: the labs first, then the questions.
    ids.forEach((id, position) => {
      if (labIds.length + position >= before) return;
      if (savedAnswers[id]) answers[id] = savedAnswers[id];
      else delete answers[id];
    });
    labIds.forEach((id, position) => {
      if (position < before) {
        if (saved[id]) labState[id] = saved[id];
        else delete labState[id];
      }
    });
  }

  if (body.action === "save") {
    if (late) return NextResponse.json({ error: "Time is up.", expired: true }, { status: 409 });
    await prisma.examSession.update({
      where: { id: session.id },
      data: { answers: JSON.stringify(answers), flagged: JSON.stringify(flagged), labState: JSON.stringify(labState), reached, strikes },
    });
    return NextResponse.json({ ok: true });
  }

  const endedBy = isReal(assessment) && strikes >= MAX_STRIKES ? "proctor" : null;
  const { attempt, graded, passed } = await finishSession(session, assessment, questions, answers, labState, isReal(assessment) ? { strikes, endedBy } : null, flagged);
  if (!attempt) return NextResponse.json({ error: "This exam has already been submitted.", submitted: true }, { status: 409 });
  const verdict = isReal(assessment) ? await simulatorVerdict(slug, studentId, assessment, attempt.id, graded, timeoutFacts(session, ids, labIds, answers, labState, graded)) : null;
  return NextResponse.json({
    result: {
      ...graded,
      passingScore: assessment.passingScore,
      passed,
      flagged,
      timeTakenSeconds: Math.round((Date.now() - session.startedAt.getTime()) / 1000),
      verdict,
      proctor: isReal(assessment) ? { strikes, endedByProctor: endedBy === "proctor" } : null,
    },
  });
}
