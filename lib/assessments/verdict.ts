/**
 * The exam simulator's verdict: pass or fail, when to book the real exam (or when the student will
 * be ready), and what to work on until then. Pure: the route passes in everything it needs.
 */

export type VerdictDomain = { code: string; title: string; weight: number; correct: number; total: number };
export type VerdictLesson = { title: string; number: string; href: string; missed: number };

export type FocusArea = {
  code: string;
  title: string;
  /** Share of the real exam, in percent. */
  weight: number;
  score: number;
  /** "relearn" below 60%, "tighten" below the pass mark. */
  level: "relearn" | "tighten";
  advice: string;
  lessons: VerdictLesson[];
};

export type Verdict = {
  status: "book-now" | "book-soon" | "close" | "not-yet" | "not-ready";
  passed: boolean;
  headline: string;
  detail: string;
  /** Booking window (pass) or the window you should be ready in (fail), from today. */
  window: { fromDays: number; toDays: number; fromDate: string; toDate: string };
  focus: FocusArea[];
  /** Simulator scores, oldest first, ending with this one. */
  trend: number[];
  /** Short extra lines: consistency, labs, trend. */
  notes: string[];
};

const HEAVY = 20;
const pctOf = (d: { correct: number; total: number }) => (d.total ? Math.round((d.correct / d.total) * 100) : 0);
const addDays = (from: Date, days: number) => new Date(from.getTime() + days * 86_400_000).toISOString().slice(0, 10);

export function examVerdict(input: {
  score: number;
  passingScore: number;
  domains: VerdictDomain[];
  /** Earlier simulator scores, oldest first. */
  previous: number[];
  /** Lessons behind the questions missed, by domain code, most missed first. */
  lessonsByDomain: Record<string, VerdictLesson[]>;
  labs: { done: number; total: number };
  /** Set when the clock ran out: the score on what was answered, and what was never reached. */
  timeout?: { answeredScore: number; questionsLeft: number; labsLeft: number } | null;
  now?: Date;
}): Verdict {
  const { score, passingScore, domains, previous, lessonsByDomain, labs } = input;
  const now = input.now ?? new Date();
  const passed = score >= passingScore;
  const margin = score - passingScore;
  const trend = [...previous.slice(-4), score];

  // Domains below the pass mark, costing the most marks first (a weak 25% domain beats a weak 10% one).
  const scored = domains.filter((d) => d.total > 0).map((d) => ({ ...d, score: pctOf(d) }));
  const cost = (d: { score: number; weight: number }) => (100 - d.score) * d.weight;
  const weak = scored.filter((d) => d.score < passingScore).sort((a, b) => cost(b) - cost(a));
  // After a pass, the heavy topics (20%+ of the exam) where marks were still dropped are worth brushing up too.
  const brushUp = passed ? scored.filter((d) => d.score >= passingScore && d.score < 90 && d.weight >= HEAVY) : [];
  const focus: FocusArea[] = [...weak, ...brushUp].sort((a, b) => cost(b) - cost(a)).slice(0, 3).map((d) => {
    const level = d.score < 60 ? "relearn" : "tighten";
    const heavy = d.weight >= HEAVY;
    const advice =
      d.score >= passingScore
        ? `${d.score}% is above the line, but it's ${d.weight}% of the real exam, so the few marks you dropped here matter more than anywhere else. Redo the lessons behind the questions you missed.`
        : level === "relearn"
        ? `${d.score}% here${heavy ? `, and it's ${d.weight}% of the real exam` : ""}. Go back through these lessons properly, then do the practice labs for them until you can configure and fix them without notes.`
        : `${d.score}% here${heavy ? `, and it's ${d.weight}% of the real exam, so every mark counts` : ""}. Redo the lessons behind the questions you missed and drill them in the daily review.`;
    return { code: d.code, title: d.title, weight: d.weight, score: d.score, level, advice, lessons: (lessonsByDomain[d.code] ?? []).slice(0, 4) };
  });
  const weakHeavy = weak.filter((d) => d.weight >= HEAVY);
  const veryWeak = scored.filter((d) => d.score < 60);

  const notes: string[] = [];
  const labPct = labs.total ? Math.round((labs.done / labs.total) * 100) : 100;
  const previousPasses = previous.filter((s) => s >= passingScore).length;
  if (previous.length) {
    const last = previous[previous.length - 1];
    const change = score - last;
    if (change >= 3) notes.push(`Up ${change} points on your last simulator (${last}% → ${score}%). What you're doing is working.`);
    else if (change <= -3) notes.push(`Down ${-change} points on your last simulator (${last}% → ${score}%). Look at which topics dropped before you change anything else.`);
  }
  if (labs.total && !(passed && labPct < 50)) {
    if (labPct < 60) notes.push(`Labs: ${labs.done} of ${labs.total} tasks. The real exam has simulations too, so do a practice lab every day until the commands come without thinking.`);
  }

  let status: Verdict["status"];
  let fromDays: number;
  let toDays: number;
  let headline: string;
  let detail: string;
  if (passed && margin >= 6 && !weakHeavy.length && !veryWeak.length && labPct >= 50) {
    status = "book-now";
    [fromDays, toDays] = [7, 14];
    headline = "Pass. You're ready: book the exam.";
    detail = `${score}% against a pass mark of ${passingScore}%, with no big topic below the line. Book a date 1 to 2 weeks out. Until then, keep the daily review going and do one practice lab a day so nothing goes cold.`;
    if (!previousPasses) notes.push("This is your first pass. Sit the simulator once more in the next few days: if you pass again, keep your date. If you don't, move it back a week.");
  } else if (passed) {
    status = "book-soon";
    [fromDays, toDays] = [14, 21];
    headline = "Pass. Book 2 to 3 weeks out, not sooner.";
    detail = labPct < 50
      ? `${score}% is a pass, but you completed only ${labs.done} of ${labs.total} lab tasks. Labs are where a lot of marks sit on the real exam, so book 2 to 3 weeks out and do a practice lab every day until then.`
      : weakHeavy.length
      ? `${score}% is a pass, but ${weakHeavy.map((d) => `${d.title} (${d.weight}% of the exam)`).join(" and ")} ${weakHeavy.length === 1 ? "is" : "are"} below the pass mark. On a different day with different questions, that's where a pass turns into a fail. Book 2 to 3 weeks out and spend that time on the topics below.`
      : `${score}% is a pass, but only by ${margin} ${margin === 1 ? "point" : "points"}, too close for exam-day nerves. Book 2 to 3 weeks out, work on ${focus.length ? "the topics below" : "your lowest topics"}, and pass the simulator again by 6 points or more before your date.`;
  } else {
    const gap = -margin;
    if (gap <= 4) {
      status = "close";
      [fromDays, toDays] = [7, 14];
      headline = "Not this time, but you're close.";
      detail = `${score}%, ${gap} ${gap === 1 ? "point" : "points"} short of ${passingScore}%. You're not ready to book today, but you should be in 1 to 2 weeks. Fix the topics below, then sit the simulator again. Book the real exam once you pass it.`;
    } else if (gap <= 10) {
      status = "not-yet";
      [fromDays, toDays] = [14, 28];
      headline = "Not ready yet. About 2 to 4 weeks away.";
      detail = `${score}%, ${gap} points short of ${passingScore}%. Don't book yet. With steady study you should be ready in about 2 to 4 weeks. Work through the topics below, then sit the simulator again.`;
    } else if (gap <= 18) {
      status = "not-yet";
      [fromDays, toDays] = [28, 56];
      headline = "Not ready yet. About 1 to 2 months away.";
      detail = `${score}%, ${gap} points short of ${passingScore}%. Be honest with yourself: booking now would most likely cost you the exam fee. Give it about 4 to 8 weeks on the topics below, and use topic exams to check each one before you sit the simulator again.`;
    } else {
      status = "not-ready";
      [fromDays, toDays] = [56, 90];
      headline = "Not ready. Give it 2 to 3 months.";
      detail = `${score}%, ${gap} points short of ${passingScore}%. That's a big gap, and it's better to hear it now than after paying for the exam. Go back through the course lessons in order with the labs, take each topic exam as you finish an area, and come back to the simulator in about 2 to 3 months.`;
    }
  }
  if (focus.length === 0 && !passed) {
    // Every domain is near the line: the marks went everywhere.
    notes.push("No single topic stands out: you lost marks a little everywhere. Mixed practice (daily review and topic exams) will help more than going deep on one area.");
  }
  // The clock ran out: what was never reached counts as wrong, so judge readiness on what was answered.
  const timeout = input.timeout;
  if (timeout && !passed) {
    const left = [
      timeout.labsLeft ? `${timeout.labsLeft} ${timeout.labsLeft === 1 ? "lab" : "labs"}` : "",
      timeout.questionsLeft ? `${timeout.questionsLeft} ${timeout.questionsLeft === 1 ? "question" : "questions"}` : "",
    ].filter(Boolean);
    const unreached = left.length ? `${left.join(" and ")} ${timeout.labsLeft + timeout.questionsLeft === 1 ? "was" : "were"} never reached and counted as wrong` : "some work was never reached";
    if (timeout.answeredScore >= passingScore) {
      status = "close";
      [fromDays, toDays] = [1, 7];
      headline = "Time ran out, not knowledge.";
      detail = `On what you answered you scored ${timeout.answeredScore}%, above the ${passingScore}% pass mark. ${unreached[0].toUpperCase()}${unreached.slice(1)}. Sit the simulator again in one go, at home with no interruptions, and keep an eye on the clock: about 10 to 12 minutes per lab, then just over a minute per question.`;
    } else {
      // Judge the window on what was answered, not on the marks the clock took away.
      const gap = passingScore - timeout.answeredScore;
      if (gap <= 4) [status, fromDays, toDays, headline] = ["close", 7, 14, "Time ran out, and you're close."];
      else if (gap <= 10) [status, fromDays, toDays, headline] = ["not-yet", 14, 28, "Time ran out. About 2 to 4 weeks away."];
      else headline = `Time ran out. ${headline}`;
      detail = `Time ran out: ${unreached}. On what you answered you scored ${timeout.answeredScore}%, so the topics below are still the work to do, and next time sit it in one go and keep an eye on the clock.`;
    }
  }
  notes.push(passed ? "Timeframes assume you keep studying about an hour a day until the exam." : "Timeframes assume about an hour of study a day. More time can shorten them; less will stretch them.");

  return {
    status,
    passed,
    headline,
    detail,
    window: { fromDays, toDays, fromDate: addDays(now, fromDays), toDate: addDays(now, toDays) },
    focus,
    trend,
    notes,
  };
}
