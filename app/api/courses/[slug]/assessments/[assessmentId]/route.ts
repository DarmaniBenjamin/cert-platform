import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guardModule } from "@/lib/billing/access";

type RouteParams = {
  params: Promise<{ slug: string; assessmentId: string }>;
};

async function getAssessment(slug: string, assessmentId: string) {
  return prisma.assessment.findFirst({
    where: {
      id: assessmentId,
      isPublished: true,
      course: { slug, isPublished: true },
    },
    include: {
      module: { select: { freeInTrial: true } },
      questions: {
        orderBy: { position: "asc" },
        include: {
          question: {
            include: { options: true },
          },
        },
      },
    },
  });
}

function validateAssessment(
  assessment: NonNullable<Awaited<ReturnType<typeof getAssessment>>>
) {
  if (assessment.questions.length === 0) {
    return "This assessment does not have any questions yet.";
  }

  if (assessment.questionCount < 1) {
    return "This assessment has an invalid question count.";
  }

  for (const item of assessment.questions) {
    const options = item.question.options;
    const correctCount = options.filter((option) => option.isCorrect).length;

    if (options.length < 2 || correctCount !== 1) {
      return "A question is missing valid answer options or has an incorrect answer configuration.";
    }
  }

  return null;
}

function stableOrder<T>(items: T[], seed: string, getId: (item: T) => string): T[] {
  function hash(value: string) {
    let result = 2166136261;

    for (let index = 0; index < value.length; index++) {
      result ^= value.charCodeAt(index);
      result = Math.imul(result, 16777619);
    }

    return result >>> 0;
  }

  return [...items].sort((a, b) => {
    const difference =
      hash(`${seed}:${getId(a)}`) - hash(`${seed}:${getId(b)}`);

    return difference || getId(a).localeCompare(getId(b));
  });
}

function prepareQuestions(assessment: NonNullable<Awaited<ReturnType<typeof getAssessment>>>) {
  let questions = assessment.questions.map((item) => ({
    id: item.question.id,
    text: item.question.text,
    options: item.question.options.map((option) => ({
      id: option.id,
      text: option.text,
    })),
  }));

  if (assessment.shuffleQuestions) {
    questions = stableOrder(
      questions,
      `${assessment.id}:questions`,
      (question) => question.id
    );
  }

  questions = questions.slice(0, assessment.questionCount);

  return questions.map((question) => ({
    ...question,
    options: assessment.shuffleAnswers
      ? stableOrder(
          question.options,
          `${assessment.id}:${question.id}:answers`,
          (option) => option.id
        )
      : question.options,
  }));
}

export async function GET(_: Request, { params }: RouteParams) {
  try {
    const { slug, assessmentId } = await params;
    const assessment = await getAssessment(slug, assessmentId);

    if (!assessment) {
      return NextResponse.json({ error: "Assessment not found." }, { status: 404 });
    }
    // Module quizzes follow their module; course-wide exams need the full plan.
    const locked = await guardModule(assessment.module?.freeInTrial ?? false);
    if (locked) return locked;

    const configurationError = validateAssessment(assessment);
    if (configurationError) {
      return NextResponse.json({ error: configurationError }, { status: 422 });
    }

    return NextResponse.json({
      assessment: {
        id: assessment.id,
        title: assessment.title,
        description: assessment.description,
        type: assessment.type,
        passingScore: assessment.passingScore,
        questions: prepareQuestions(assessment),
      },
    });
  } catch (error) {
    console.error("Assessment loading error:", error);
    return NextResponse.json({ error: "Unable to load assessment." }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { slug, assessmentId } = await params;
    const body = await request.json();

    if (!Array.isArray(body.answers)) {
      return NextResponse.json({ error: "Invalid answers submitted." }, { status: 400 });
    }

    const assessment = await getAssessment(slug, assessmentId);

    if (!assessment) {
      return NextResponse.json({ error: "Assessment not found." }, { status: 404 });
    }
    // Module quizzes follow their module; course-wide exams need the full plan.
    const locked = await guardModule(assessment.module?.freeInTrial ?? false);
    if (locked) return locked;

    const configurationError = validateAssessment(assessment);
    if (configurationError) {
      return NextResponse.json({ error: configurationError }, { status: 422 });
    }

    const selectedQuestions = prepareQuestions(assessment);
    const questionMap = new Map(
      assessment.questions.map((item) => [item.question.id, item.question])
    );
    const submitted = new Map<string, string>();

    for (const answer of body.answers) {
      if (
        !answer ||
        typeof answer.questionId !== "string" ||
        typeof answer.optionId !== "string" ||
        submitted.has(answer.questionId)
      ) {
        return NextResponse.json({ error: "Invalid answer format." }, { status: 400 });
      }

      submitted.set(answer.questionId, answer.optionId);
    }

    if (
      submitted.size !== selectedQuestions.length ||
      selectedQuestions.some((question) => !submitted.has(question.id))
    ) {
      return NextResponse.json({ error: "Please answer every question." }, { status: 400 });
    }

    let correctCount = 0;

    const results = selectedQuestions.map((question) => {
      const fullQuestion = questionMap.get(question.id)!;
      const selectedOptionId = submitted.get(question.id)!;
      const selectedOption = fullQuestion.options.find(
        (option) => option.id === selectedOptionId
      );

      if (!selectedOption) {
        return {
          invalid: true as const,
        };
      }

      const correctOption = fullQuestion.options.find((option) => option.isCorrect);

      if (!correctOption) {
        throw new Error("A question has no correct answer configured.");
      }

      const isCorrect = selectedOption.isCorrect;

      if (isCorrect) correctCount++;

      return {
        questionId: question.id,
        question: fullQuestion.text,
        selectedOptionId,
        selectedOptionText: selectedOption.text,
        correctOptionId: correctOption.id,
        correctOptionText: correctOption.text,
        isCorrect,
        explanation: fullQuestion.explanation,
      };
    });

    if (results.some((result) => "invalid" in result)) {
      return NextResponse.json(
        { error: "An answer option does not belong to its question." },
        { status: 400 }
      );
    }

    const totalQuestions = selectedQuestions.length;
    const score = totalQuestions
      ? Math.round((correctCount / totalQuestions) * 100)
      : 0;

    return NextResponse.json({
      result: {
        score,
        correctCount,
        totalQuestions,
        passingScore: assessment.passingScore,
        passed: score >= assessment.passingScore,
        results,
      },
    });
  } catch (error) {
    console.error("Assessment submission error:", error);
    return NextResponse.json(
      { error: "Unable to grade this assessment. Please try again." },
      { status: 500 }
    );
  }
}
