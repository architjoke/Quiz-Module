import { Prisma } from "@prisma/client";
import { z } from "zod";
import { CONTENT_STATUS, TEST_ATTEMPT_STATUS } from "../config/constants.js";
import { ApiError } from "../lib/ApiError.js";
import { prisma } from "../lib/prisma.js";
import { gradeAnswer } from "../utils/grading.utils.js";
import {
  buildPaginationMeta,
  getPagination,
  type Paginated,
} from "../utils/pagination.utils.js";
import { roundTo } from "../utils/number.utils.js";
import { assertContentStatusTransition } from "./content-status.js";
import { createNotification } from "./notification.service.js";
import type {
  AdminListTestsQuery,
  AttachTestQuestionsInput,
  CreateTestInput,
  UpdateTestInput,
  UpdateTestQuestionInput,
} from "../validators/admin.assessment.validators.js";
import type {
  ListTestsQuery,
  SaveAnswersInput,
} from "../validators/assessment.validators.js";

type Tx = Prisma.TransactionClient;

const TX_OPTIONS = { timeout: 30_000, maxWait: 10_000 } as const;

// ─── Attempt snapshot ────────────────────────────────────────────────────────
// Taken when an attempt starts. It freezes question order, marks and the
// answer key so grading is unaffected by later content edits. It is persisted
// in `test_attempts.test_snapshot` and is NEVER returned to clients.

const snapshotSchema = z.object({
  title: z.string(),
  durationMinutes: z.number(),
  totalMarks: z.number(),
  passingScore: z.string(),
  questions: z.array(
    z.object({
      testQuestionId: z.string(),
      questionId: z.string(),
      displayOrder: z.number(),
      topicId: z.string(),
      marks: z.string(),
      version: z.number(),
      correctOptionId: z.string().nullable(),
      correctNumeric: z.string().nullable(),
      numericTolerance: z.string().nullable(),
    })
  ),
});

type TestSnapshot = z.infer<typeof snapshotSchema>;
type SnapshotQuestion = TestSnapshot["questions"][number];

const parseSnapshot = (raw: unknown): TestSnapshot => {
  const parsed = snapshotSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(
      500,
      "Test attempt data is corrupted",
      "ATTEMPT_SNAPSHOT_INVALID"
    );
  }
  return parsed.data;
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Transaction-scoped advisory lock: serializes work on one logical key. */
const advisoryLock = (tx: Tx, key: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}::text, 0))`;

const toNumber = (value: Prisma.Decimal | null | undefined): number | null =>
  value === null || value === undefined ? null : value.toNumber();

const percentage = (score: number, total: number): number =>
  total > 0 ? roundTo((score / total) * 100, 2) : 0;

const visibleTestWhere = (now: Date): Prisma.TestWhereInput => ({
  status: CONTENT_STATUS.PUBLISHED,
  cmaPart: { isActive: true },
  AND: [
    { OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] },
    { OR: [{ availableTo: null }, { availableTo: { gte: now } }] },
  ],
});

const findOwnedAttempt = async (attemptId: string, userId: string) => {
  const attempt = await prisma.testAttempt.findFirst({
    where: { id: attemptId, userId },
    select: {
      id: true,
      testId: true,
      status: true,
      expiresAt: true,
      score: true,
    },
  });
  if (!attempt) {
    throw ApiError.notFound("Test attempt not found", "ATTEMPT_NOT_FOUND");
  }
  return attempt;
};

const isFinished = (status: string) =>
  status === TEST_ATTEMPT_STATUS.SUBMITTED ||
  status === TEST_ATTEMPT_STATUS.SCORED ||
  status === TEST_ATTEMPT_STATUS.REVIEWED;

// ─── Listing & details ───────────────────────────────────────────────────────

export const listTests = async (
  userId: string,
  query: ListTestsQuery
): Promise<Paginated<unknown>> => {
  const pagination = getPagination(query);
  const where: Prisma.TestWhereInput = {
    AND: [
      visibleTestWhere(new Date()),
      query.cmaPartId ? { cmaPartId: query.cmaPartId } : {},
    ],
  };

  const [tests, total] = await prisma.$transaction([
    prisma.test.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
      select: {
        id: true,
        cmaPartId: true,
        title: true,
        description: true,
        durationMinutes: true,
        totalMarks: true,
        passingScore: true,
        availableFrom: true,
        availableTo: true,
        cmaPart: { select: { id: true, title: true, slug: true } },
        _count: { select: { questions: true } },
        attempts: {
          where: { userId },
          orderBy: { startedAt: "desc" },
          take: 1,
          select: {
            id: true,
            status: true,
            startedAt: true,
            submittedAt: true,
            score: true,
            passed: true,
          },
        },
      },
    }),
    prisma.test.count({ where }),
  ]);

  const items = tests.map(({ _count, attempts, passingScore, ...test }) => ({
    ...test,
    passingScore: passingScore.toNumber(),
    questionCount: _count.questions,
    lastAttempt: attempts[0]
      ? { ...attempts[0], score: toNumber(attempts[0].score) }
      : null,
  }));

  return { items, meta: buildPaginationMeta(pagination, total) };
};

export const getTest = async (userId: string, testId: string) => {
  const test = await prisma.test.findFirst({
    where: { AND: [visibleTestWhere(new Date()), { id: testId }] },
    select: {
      id: true,
      cmaPartId: true,
      title: true,
      description: true,
      durationMinutes: true,
      totalMarks: true,
      passingScore: true,
      availableFrom: true,
      availableTo: true,
      cmaPart: { select: { id: true, title: true, slug: true } },
      // Topic breakdown only: no question text, options or answers.
      questions: {
        select: {
          question: {
            select: { topic: { select: { id: true, title: true } } },
          },
        },
      },
      attempts: {
        where: { userId },
        orderBy: { startedAt: "desc" },
        take: 5,
        select: {
          id: true,
          status: true,
          startedAt: true,
          submittedAt: true,
          expiresAt: true,
          score: true,
          passed: true,
        },
      },
    },
  });
  if (!test) throw ApiError.notFound("Test not found", "TEST_NOT_FOUND");

  const topicCounts = new Map<
    string,
    { id: string; title: string; questionCount: number }
  >();
  for (const { question } of test.questions) {
    const entry = topicCounts.get(question.topic.id) ?? {
      id: question.topic.id,
      title: question.topic.title,
      questionCount: 0,
    };
    entry.questionCount += 1;
    topicCounts.set(entry.id, entry);
  }

  const { questions, attempts, passingScore, ...rest } = test;
  return {
    ...rest,
    passingScore: passingScore.toNumber(),
    questionCount: questions.length,
    topics: [...topicCounts.values()],
    attempts: attempts.map((attempt) => ({
      ...attempt,
      score: toNumber(attempt.score),
    })),
  };
};

// ─── Attempt payload (what the student sees while taking a test) ─────────────

const loadAttemptPayload = async (attemptId: string, userId: string) => {
  const attempt = await prisma.testAttempt.findFirst({
    where: { id: attemptId, userId },
    select: {
      id: true,
      testId: true,
      status: true,
      startedAt: true,
      expiresAt: true,
      testSnapshot: true,
      test: {
        select: {
          id: true,
          title: true,
          durationMinutes: true,
          totalMarks: true,
        },
      },
      answers: {
        select: {
          questionId: true,
          selectedOptionId: true,
          numericAnswer: true,
          timeSpentSeconds: true,
        },
      },
    },
  });
  if (!attempt)
    throw ApiError.notFound("Test attempt not found", "ATTEMPT_NOT_FOUND");

  const snapshot = parseSnapshot(attempt.testSnapshot);
  const questions = await prisma.question.findMany({
    where: { id: { in: snapshot.questions.map((q) => q.questionId) } },
    select: {
      id: true,
      questionType: true,
      questionText: true,
      difficulty: true,
      topic: { select: { id: true, title: true } },
      // `isCorrect` / explanation are deliberately NOT selected.
      options: {
        orderBy: { displayOrder: "asc" },
        select: { id: true, optionText: true, displayOrder: true },
      },
    },
  });
  const questionById = new Map(questions.map((q) => [q.id, q]));

  return {
    attempt: {
      id: attempt.id,
      testId: attempt.testId,
      title: attempt.test.title,
      status: attempt.status,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      durationMinutes: attempt.test.durationMinutes,
      totalMarks: attempt.test.totalMarks,
      secondsRemaining: Math.max(
        0,
        Math.floor((attempt.expiresAt.getTime() - Date.now()) / 1000)
      ),
    },
    questions: snapshot.questions
      .slice()
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((sq) => {
        const question = questionById.get(sq.questionId);
        return {
          questionId: sq.questionId,
          displayOrder: sq.displayOrder,
          marks: Number(sq.marks),
          questionType: question?.questionType ?? null,
          questionText: question?.questionText ?? "",
          difficulty: question?.difficulty ?? null,
          topic: question?.topic ?? null,
          options: question?.options ?? [],
        };
      }),
    answers: attempt.answers.map((answer) => ({
      questionId: answer.questionId,
      selectedOptionId: answer.selectedOptionId,
      numericAnswer: toNumber(answer.numericAnswer),
      timeSpentSeconds: answer.timeSpentSeconds,
    })),
  };
};

// ─── Start ───────────────────────────────────────────────────────────────────

/**
 * Starts a test, or resumes the student's running attempt for it. Attempts whose
 * time already ran out are auto-submitted first.
 */
export const startTest = async (userId: string, testId: string) => {
  const now = new Date();

  const test = await prisma.test.findFirst({
    where: { AND: [visibleTestWhere(now), { id: testId }] },
    select: {
      id: true,
      title: true,
      durationMinutes: true,
      totalMarks: true,
      passingScore: true,
      version: true,
      questions: {
        orderBy: { displayOrder: "asc" },
        where: {
          question: {
            status: CONTENT_STATUS.PUBLISHED,
            topic: { subject: { cmaPart: { isActive: true } } },
          },
        },
        select: {
          id: true,
          questionId: true,
          displayOrder: true,
          marks: true,
          question: {
            select: {
              topicId: true,
              version: true,
              correctNumeric: true,
              numericTolerance: true,
              options: { select: { id: true, isCorrect: true } },
            },
          },
        },
      },
      _count: { select: { questions: true } },
    },
  });
  if (!test) throw ApiError.notFound("Test not found", "TEST_NOT_FOUND");
  if (test.questions.length === 0) {
    throw ApiError.conflict("This test has no questions yet", "TEST_NOT_READY");
  }
  if (test.questions.length !== test._count.questions) {
    throw ApiError.conflict(
      "This test contains unpublished or inactive questions and cannot be started",
      "TEST_NOT_READY"
    );
  }

  const marksSum = test.questions.reduce(
    (sum, q) => sum + q.marks.toNumber(),
    0
  );
  if (Math.abs(marksSum - test.totalMarks) > 0.001) {
    throw ApiError.conflict(
      "This test has inconsistent total marks and cannot be started",
      "TEST_NOT_READY"
    );
  }

  // Close out running attempts whose time already elapsed.
  const stale = await prisma.testAttempt.findMany({
    where: {
      userId,
      testId,
      status: TEST_ATTEMPT_STATUS.IN_PROGRESS,
      expiresAt: { lte: now },
    },
    select: { id: true },
  });
  for (const { id } of stale) {
    await finalizeAttempt(id, userId);
  }

  const snapshot: TestSnapshot = {
    title: test.title,
    durationMinutes: test.durationMinutes,
    totalMarks: test.totalMarks,
    passingScore: test.passingScore.toString(),
    questions: test.questions.map((tq) => ({
      testQuestionId: tq.id,
      questionId: tq.questionId,
      displayOrder: tq.displayOrder,
      topicId: tq.question.topicId,
      marks: tq.marks.toString(),
      version: tq.question.version,
      correctOptionId: tq.question.options.find((o) => o.isCorrect)?.id ?? null,
      correctNumeric: tq.question.correctNumeric?.toString() ?? null,
      numericTolerance: tq.question.numericTolerance?.toString() ?? null,
    })),
  };

  if (
    snapshot.questions.some(
      (q) => !q.correctOptionId && q.correctNumeric === null
    )
  ) {
    throw ApiError.conflict(
      "This test contains questions that cannot be graded",
      "TEST_NOT_READY"
    );
  }

  const { attemptId, resumed } = await prisma.$transaction(async (tx) => {
    await advisoryLock(tx, `test-start:${userId}:${testId}`);

    const running = await tx.testAttempt.findFirst({
      where: {
        userId,
        testId,
        status: TEST_ATTEMPT_STATUS.IN_PROGRESS,
        expiresAt: { gt: new Date() },
      },
      orderBy: { startedAt: "desc" },
      select: { id: true },
    });
    if (running) return { attemptId: running.id, resumed: true };

    const startedAt = new Date();
    const created = await tx.testAttempt.create({
      data: {
        testId,
        userId,
        status: TEST_ATTEMPT_STATUS.IN_PROGRESS,
        startedAt,
        expiresAt: new Date(
          startedAt.getTime() + test.durationMinutes * 60 * 1000
        ),
        testVersion: test.version,
        testSnapshot: snapshot as unknown as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
    return { attemptId: created.id, resumed: false };
  }, TX_OPTIONS);

  const payload = await loadAttemptPayload(attemptId, userId);
  return { ...payload, resumed };
};

// ─── Save answers ────────────────────────────────────────────────────────────

export const saveAnswers = async (
  userId: string,
  attemptId: string,
  input: SaveAnswersInput
) => {
  const attempt = await prisma.testAttempt.findFirst({
    where: { id: attemptId, userId },
    select: {
      id: true,
      testId: true,
      status: true,
      expiresAt: true,
      testSnapshot: true,
    },
  });
  if (!attempt)
    throw ApiError.notFound("Test attempt not found", "ATTEMPT_NOT_FOUND");

  if (attempt.status !== TEST_ATTEMPT_STATUS.IN_PROGRESS) {
    throw ApiError.conflict(
      "This attempt has already been submitted",
      "ATTEMPT_NOT_IN_PROGRESS",
      { status: attempt.status }
    );
  }
  if (Date.now() > attempt.expiresAt.getTime()) {
    await finalizeAttempt(attempt.id, userId);
    throw ApiError.conflict(
      "Time is up. The attempt was submitted automatically.",
      "ATTEMPT_EXPIRED",
      { attemptId: attempt.id }
    );
  }

  const snapshot = parseSnapshot(attempt.testSnapshot);
  const snapshotByQuestion = new Map<string, SnapshotQuestion>(
    snapshot.questions.map((q) => [q.questionId, q])
  );

  // Every answer must target a question of this test and a valid option of that question.
  const optionRows = await prisma.questionOption.findMany({
    where: { questionId: { in: [...snapshotByQuestion.keys()] } },
    select: { id: true, questionId: true },
  });
  const optionToQuestion = new Map(optionRows.map((o) => [o.id, o.questionId]));

  for (const answer of input.answers) {
    const sq = snapshotByQuestion.get(answer.questionId);
    if (!sq) {
      throw ApiError.badRequest(
        "Question does not belong to this test",
        "INVALID_QUESTION",
        { questionId: answer.questionId }
      );
    }
    if (answer.selectedOptionId) {
      if (optionToQuestion.get(answer.selectedOptionId) !== answer.questionId) {
        throw ApiError.badRequest(
          "Selected option does not belong to the question",
          "INVALID_OPTION",
          {
            questionId: answer.questionId,
            selectedOptionId: answer.selectedOptionId,
          }
        );
      }
    }
    if (
      answer.numericAnswer !== undefined &&
      answer.numericAnswer !== null &&
      sq.correctOptionId
    ) {
      throw ApiError.badRequest(
        "This question expects a selected option, not a numeric answer",
        "INVALID_ANSWER_TYPE",
        { questionId: answer.questionId }
      );
    }
    if (answer.selectedOptionId && !sq.correctOptionId) {
      throw ApiError.badRequest(
        "This question expects a numeric answer, not a selected option",
        "INVALID_ANSWER_TYPE",
        { questionId: answer.questionId }
      );
    }
  }

  const outcome = await prisma.$transaction(async (tx) => {
    await advisoryLock(tx, `attempt:${attempt.id}`);

    // Re-check under the lock so a concurrent submit / expiry cannot be overtaken.
    const current = await tx.testAttempt.findUniqueOrThrow({
      where: { id: attempt.id },
      select: { status: true, expiresAt: true },
    });
    if (current.status !== TEST_ATTEMPT_STATUS.IN_PROGRESS) {
      return { kind: "closed" as const, status: current.status };
    }
    if (Date.now() > current.expiresAt.getTime()) {
      return { kind: "expired" as const };
    }

    for (const answer of input.answers) {
      const sq = snapshotByQuestion.get(answer.questionId)!;

      // Choosing an option clears any numeric answer and vice versa.
      let selectedOptionId = answer.selectedOptionId;
      let numericAnswer = answer.numericAnswer;
      if (selectedOptionId) numericAnswer = null;
      else if (numericAnswer !== undefined && numericAnswer !== null)
        selectedOptionId = null;

      await tx.testAttemptAnswer.upsert({
        where: {
          testAttemptId_questionId: {
            testAttemptId: attempt.id,
            questionId: answer.questionId,
          },
        },
        create: {
          testAttemptId: attempt.id,
          testId: attempt.testId,
          testQuestionId: sq.testQuestionId,
          questionId: answer.questionId,
          selectedOptionId: selectedOptionId ?? null,
          numericAnswer: numericAnswer ?? null,
          timeSpentSeconds: answer.timeSpentSeconds ?? null,
          questionVersion: sq.version,
        },
        update: {
          selectedOptionId,
          numericAnswer,
          timeSpentSeconds: answer.timeSpentSeconds,
        },
      });
    }
    return { kind: "saved" as const };
  }, TX_OPTIONS);

  if (outcome.kind === "expired") {
    await finalizeAttempt(attempt.id, userId);
    throw ApiError.conflict(
      "Time is up. The attempt was submitted automatically.",
      "ATTEMPT_EXPIRED",
      { attemptId: attempt.id }
    );
  }
  if (outcome.kind === "closed") {
    throw ApiError.conflict(
      "This attempt has already been submitted",
      "ATTEMPT_NOT_IN_PROGRESS",
      { status: outcome.status }
    );
  }

  return {
    attemptId: attempt.id,
    status: TEST_ATTEMPT_STATUS.IN_PROGRESS,
    savedCount: input.answers.length,
    savedAt: new Date(),
    expiresAt: attempt.expiresAt,
    secondsRemaining: Math.max(
      0,
      Math.floor((attempt.expiresAt.getTime() - Date.now()) / 1000)
    ),
  };
};

// ─── Finalize (submit + score) ───────────────────────────────────────────────

interface TopicAccumulator {
  topicId: string;
  totalQuestions: number;
  correctCount: number;
  score: Prisma.Decimal;
  timeSpentSeconds: number | null;
}

/**
 * Submits and scores an attempt exactly once. Safe to call repeatedly or
 * concurrently: it serializes on an advisory lock and is a no-op for attempts
 * that are already scored. Used for explicit submit and for auto-submit on expiry.
 */
const finalizeAttempt = async (
  attemptId: string,
  userId: string
): Promise<void> => {
  await prisma.$transaction(async (tx) => {
    await advisoryLock(tx, `attempt:${attemptId}`);

    const attempt = await tx.testAttempt.findFirst({
      where: { id: attemptId, userId },
      select: {
        id: true,
        status: true,
        score: true,
        expiresAt: true,
        testSnapshot: true,
      },
    });
    if (!attempt)
      throw ApiError.notFound("Test attempt not found", "ATTEMPT_NOT_FOUND");

    if (attempt.status === TEST_ATTEMPT_STATUS.NOT_STARTED) {
      throw ApiError.conflict(
        "This attempt has not been started",
        "ATTEMPT_NOT_STARTED"
      );
    }
    // Idempotent: already scored.
    if (
      attempt.status === TEST_ATTEMPT_STATUS.SCORED ||
      attempt.status === TEST_ATTEMPT_STATUS.REVIEWED ||
      (attempt.status === TEST_ATTEMPT_STATUS.SUBMITTED &&
        attempt.score !== null)
    ) {
      return;
    }

    const snapshot = parseSnapshot(attempt.testSnapshot);
    const now = new Date();

    if (attempt.status === TEST_ATTEMPT_STATUS.IN_PROGRESS) {
      await tx.testAttempt.update({
        where: { id: attempt.id },
        data: {
          status: TEST_ATTEMPT_STATUS.SUBMITTED,
          // Auto-submitted attempts are stamped with the deadline, not "now".
          submittedAt: now > attempt.expiresAt ? attempt.expiresAt : now,
        },
      });
    }

    const answers = await tx.testAttemptAnswer.findMany({
      where: { testAttemptId: attempt.id },
      select: {
        id: true,
        questionId: true,
        selectedOptionId: true,
        numericAnswer: true,
        timeSpentSeconds: true,
      },
    });
    const answerByQuestion = new Map(answers.map((a) => [a.questionId, a]));

    let totalScore = new Prisma.Decimal(0);
    const topics = new Map<string, TopicAccumulator>();
    const correctIdsByMarks = new Map<string, string[]>();
    const wrongAnswerIds: string[] = [];
    const blankAnswerIds: string[] = [];
    const wrongMistakes: {
      questionId: string;
      topicId: string;
      selectedOptionId: string | null;
    }[] = [];
    const correctQuestionIds: string[] = [];

    for (const sq of snapshot.questions) {
      const topic =
        topics.get(sq.topicId) ??
        ({
          topicId: sq.topicId,
          totalQuestions: 0,
          correctCount: 0,
          score: new Prisma.Decimal(0),
          timeSpentSeconds: null,
        } satisfies TopicAccumulator);
      topics.set(sq.topicId, topic);
      topic.totalQuestions += 1;

      const answer = answerByQuestion.get(sq.questionId);
      if (!answer) continue;

      if (answer.timeSpentSeconds !== null) {
        topic.timeSpentSeconds =
          (topic.timeSpentSeconds ?? 0) + answer.timeSpentSeconds;
      }

      const isCorrect = gradeAnswer(
        {
          correctOptionId: sq.correctOptionId,
          correctNumeric: sq.correctNumeric,
          numericTolerance: sq.numericTolerance,
        },
        {
          selectedOptionId: answer.selectedOptionId,
          numericAnswer: answer.numericAnswer,
        }
      );

      if (isCorrect === true) {
        const marks = new Prisma.Decimal(sq.marks);
        totalScore = totalScore.plus(marks);
        topic.score = topic.score.plus(marks);
        topic.correctCount += 1;
        const key = marks.toFixed(2);
        correctIdsByMarks.set(key, [
          ...(correctIdsByMarks.get(key) ?? []),
          answer.id,
        ]);
        correctQuestionIds.push(sq.questionId);
      } else if (isCorrect === false) {
        wrongAnswerIds.push(answer.id);
        wrongMistakes.push({
          questionId: sq.questionId,
          topicId: sq.topicId,
          selectedOptionId: answer.selectedOptionId,
        });
      } else {
        blankAnswerIds.push(answer.id);
      }
    }

    for (const [marks, ids] of correctIdsByMarks) {
      await tx.testAttemptAnswer.updateMany({
        where: { id: { in: ids } },
        data: { isCorrect: true, marksAwarded: marks },
      });
    }
    if (wrongAnswerIds.length > 0) {
      await tx.testAttemptAnswer.updateMany({
        where: { id: { in: wrongAnswerIds } },
        data: { isCorrect: false, marksAwarded: 0 },
      });
    }
    if (blankAnswerIds.length > 0) {
      await tx.testAttemptAnswer.updateMany({
        where: { id: { in: blankAnswerIds } },
        data: { marksAwarded: 0 },
      });
    }

    await tx.testTopicResult.createMany({
      data: [...topics.values()].map((topic) => ({
        testAttemptId: attempt.id,
        topicId: topic.topicId,
        totalQuestions: topic.totalQuestions,
        correctCount: topic.correctCount,
        score: topic.score,
        timeSpentSeconds: topic.timeSpentSeconds,
      })),
      skipDuplicates: true,
    });

    // Feed the mistake notebook from wrong test answers; close mistakes that are now answered correctly.
    if (wrongMistakes.length > 0) {
      const open = await tx.mistake.findMany({
        where: {
          userId,
          resolved: false,
          questionId: { in: wrongMistakes.map((m) => m.questionId) },
        },
        select: { questionId: true },
      });
      const openQuestionIds = new Set(open.map((m) => m.questionId));
      const toCreate = wrongMistakes.filter(
        (m) => !openQuestionIds.has(m.questionId)
      );
      if (toCreate.length > 0) {
        await tx.mistake.createMany({
          data: toCreate.map((m) => ({
            userId,
            questionId: m.questionId,
            topicId: m.topicId,
            selectedOptionId: m.selectedOptionId,
            errorType: "TEST_ATTEMPT",
          })),
        });
      }
    }
    if (correctQuestionIds.length > 0) {
      await tx.mistake.updateMany({
        where: {
          userId,
          resolved: false,
          questionId: { in: correctQuestionIds },
        },
        data: { resolved: true, resolvedAt: now },
      });
    }

    const passingScore = new Prisma.Decimal(snapshot.passingScore);
    await tx.testAttempt.update({
      where: { id: attempt.id },
      data: {
        status: TEST_ATTEMPT_STATUS.SCORED,
        score: totalScore,
        passed: totalScore.gte(passingScore),
      },
    });
  }, TX_OPTIONS);
};

export const submitAttempt = async (userId: string, attemptId: string) => {
  const before = await findOwnedAttempt(attemptId, userId);
  await finalizeAttempt(attemptId, userId);
  const result = await buildResult(attemptId, userId);

  // Notify once, on the submit that actually scored the attempt (submit is idempotent).
  if (before.score === null && !isFinished(before.status)) {
    await createNotification({
      userId,
      type: "TEST_SCORED",
      title: `Your result for ${result.attempt.title} is ready`,
      body: `You scored ${result.summary.score}/${result.summary.totalMarks} (${result.summary.percentage}%) — ${result.summary.passed ? "passed" : "not passed yet"}.`,
    });
  }
  return result;
};

// ─── Result ──────────────────────────────────────────────────────────────────

const buildResult = async (attemptId: string, userId: string) => {
  const attempt = await prisma.testAttempt.findFirst({
    where: { id: attemptId, userId },
    select: {
      id: true,
      testId: true,
      status: true,
      startedAt: true,
      submittedAt: true,
      expiresAt: true,
      score: true,
      passed: true,
      testSnapshot: true,
      test: { select: { title: true, totalMarks: true } },
      topicResults: {
        select: {
          topicId: true,
          totalQuestions: true,
          correctCount: true,
          score: true,
          timeSpentSeconds: true,
          topic: { select: { id: true, title: true } },
        },
      },
      answers: {
        select: {
          questionId: true,
          selectedOptionId: true,
          numericAnswer: true,
          isCorrect: true,
          marksAwarded: true,
          timeSpentSeconds: true,
        },
      },
    },
  });
  if (!attempt)
    throw ApiError.notFound("Test attempt not found", "ATTEMPT_NOT_FOUND");

  const snapshot = parseSnapshot(attempt.testSnapshot);
  const questions = await prisma.question.findMany({
    where: { id: { in: snapshot.questions.map((q) => q.questionId) } },
    select: {
      id: true,
      questionType: true,
      questionText: true,
      explanation: true,
      topic: { select: { id: true, title: true } },
      options: {
        orderBy: { displayOrder: "asc" },
        select: {
          id: true,
          optionText: true,
          displayOrder: true,
          isCorrect: true,
        },
      },
    },
  });
  const questionById = new Map(questions.map((q) => [q.id, q]));
  const answerByQuestion = new Map(
    attempt.answers.map((a) => [a.questionId, a])
  );

  const score = toNumber(attempt.score) ?? 0;
  // Prefer the frozen snapshot so later edits to the live test do not rewrite history.
  const totalMarks = snapshot.totalMarks || attempt.test.totalMarks;

  const reviewed = snapshot.questions
    .slice()
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((sq) => {
      const question = questionById.get(sq.questionId);
      const answer = answerByQuestion.get(sq.questionId);
      return {
        questionId: sq.questionId,
        displayOrder: sq.displayOrder,
        marks: Number(sq.marks),
        marksAwarded: toNumber(answer?.marksAwarded) ?? 0,
        questionType: question?.questionType ?? null,
        questionText: question?.questionText ?? "",
        explanation: question?.explanation ?? null,
        topic: question?.topic ?? null,
        options: question?.options ?? [],
        selectedOptionId: answer?.selectedOptionId ?? null,
        numericAnswer: toNumber(answer?.numericAnswer),
        correctOptionId: sq.correctOptionId,
        correctNumeric:
          sq.correctNumeric !== null ? Number(sq.correctNumeric) : null,
        isCorrect: answer?.isCorrect ?? null,
        timeSpentSeconds: answer?.timeSpentSeconds ?? null,
      };
    });

  const correct = reviewed.filter((q) => q.isCorrect === true).length;
  const incorrect = reviewed.filter((q) => q.isCorrect === false).length;

  return {
    attempt: {
      id: attempt.id,
      testId: attempt.testId,
      title: attempt.test.title,
      status: attempt.status,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      expiresAt: attempt.expiresAt,
    },
    summary: {
      score,
      totalMarks,
      percentage: percentage(score, totalMarks),
      passingScore: Number(snapshot.passingScore),
      passed: attempt.passed ?? false,
      totalQuestions: reviewed.length,
      correct,
      incorrect,
      unanswered: reviewed.length - correct - incorrect,
    },
    topicResults: attempt.topicResults.map((result) => ({
      topic: result.topic,
      totalQuestions: result.totalQuestions,
      correctCount: result.correctCount,
      score: toNumber(result.score) ?? 0,
      accuracy: percentage(result.correctCount, result.totalQuestions),
      timeSpentSeconds: result.timeSpentSeconds,
    })),
    questions: reviewed,
  };
};

/**
 * Returns the scored result. Answers/explanations are only exposed once the
 * attempt is finished; a running attempt whose time ran out is auto-submitted.
 */
export const getAttemptResult = async (userId: string, attemptId: string) => {
  const attempt = await findOwnedAttempt(attemptId, userId);

  if (attempt.status === TEST_ATTEMPT_STATUS.NOT_STARTED) {
    throw ApiError.conflict(
      "This attempt has not been started",
      "ATTEMPT_NOT_STARTED"
    );
  }

  if (attempt.status === TEST_ATTEMPT_STATUS.IN_PROGRESS) {
    if (Date.now() <= attempt.expiresAt.getTime()) {
      throw ApiError.conflict(
        "Results are available after the attempt is submitted",
        "ATTEMPT_IN_PROGRESS"
      );
    }
    await finalizeAttempt(attempt.id, userId);
  } else if (isFinished(attempt.status) && attempt.score === null) {
    // Submitted but not scored yet (should not normally happen): heal it.
    await finalizeAttempt(attempt.id, userId);
  }

  return buildResult(attempt.id, userId);
};

// ─── Admin authoring ─────────────────────────────────────────────────────────

const testAdminSelect = {
  id: true,
  cmaPartId: true,
  title: true,
  description: true,
  durationMinutes: true,
  totalMarks: true,
  passingScore: true,
  status: true,
  version: true,
  availableFrom: true,
  availableTo: true,
  createdAt: true,
  updatedAt: true,
  cmaPart: { select: { id: true, title: true, slug: true } },
  _count: { select: { questions: true } },
} satisfies Prisma.TestSelect;

const testAdminDetailSelect = {
  ...testAdminSelect,
  questions: {
    orderBy: { displayOrder: "asc" },
    select: {
      id: true,
      questionId: true,
      displayOrder: true,
      marks: true,
      question: {
        select: {
          id: true,
          questionText: true,
          questionType: true,
          status: true,
          topic: { select: { id: true, title: true } },
        },
      },
    },
  },
} satisfies Prisma.TestSelect;

const round2 = (value: number) => Math.round(value * 100) / 100;

export const adminListTests = async (
  query: AdminListTestsQuery
): Promise<Paginated<unknown>> => {
  const pagination = getPagination(query);
  const where: Prisma.TestWhereInput = {
    ...(query.cmaPartId ? { cmaPartId: query.cmaPartId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? { title: { contains: query.search, mode: "insensitive" } }
      : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.test.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
      select: testAdminSelect,
    }),
    prisma.test.count({ where }),
  ]);
  return { items, meta: buildPaginationMeta(pagination, total) };
};

export const adminGetTest = async (testId: string) => {
  const test = await prisma.test.findUnique({
    where: { id: testId },
    select: testAdminDetailSelect,
  });
  if (!test) throw ApiError.notFound("Test not found", "TEST_NOT_FOUND");
  return test;
};

export const createTest = async (input: CreateTestInput) => {
  const part = await prisma.cmaPart.findUnique({
    where: { id: input.cmaPartId },
    select: { id: true },
  });
  if (!part) throw ApiError.notFound("CMA part not found", "PART_NOT_FOUND");

  return prisma.test.create({
    data: {
      cmaPartId: input.cmaPartId,
      title: input.title,
      description: input.description ?? null,
      durationMinutes: input.durationMinutes,
      // Derived from attached questions; see recomputeTestTotals.
      totalMarks: 0,
      passingScore: input.passingScore,
      status: CONTENT_STATUS.DRAFT,
      availableFrom: input.availableFrom ?? null,
      availableTo: input.availableTo ?? null,
    },
    select: testAdminDetailSelect,
  });
};

/** Keeps `totalMarks` equal to the sum of question marks (required by `startTest`) and bumps the version. */
const recomputeTestTotals = async (tx: Tx, testId: string) => {
  const sum = await tx.testQuestion.aggregate({
    where: { testId },
    _sum: { marks: true },
  });
  await tx.test.update({
    where: { id: testId },
    data: {
      totalMarks: Math.round(sum._sum.marks?.toNumber() ?? 0),
      version: { increment: 1 },
    },
  });
};

/** Everything `startTest` needs; thrown with all problems at once. */
const assertTestPublishable = async (testId: string, passingScore: number) => {
  const test = await prisma.test.findUnique({
    where: { id: testId },
    select: {
      totalMarks: true,
      durationMinutes: true,
      questions: {
        select: {
          marks: true,
          question: {
            select: {
              id: true,
              status: true,
              correctNumeric: true,
              options: { select: { isCorrect: true } },
            },
          },
        },
      },
    },
  });
  if (!test) throw ApiError.notFound("Test not found", "TEST_NOT_FOUND");

  const problems: string[] = [];
  if (test.questions.length === 0) problems.push("Test has no questions");

  const marksSum = test.questions.reduce(
    (sum, tq) => sum + tq.marks.toNumber(),
    0
  );
  if (Math.abs(marksSum - test.totalMarks) > 0.001) {
    problems.push(
      `Question marks must add up to a whole number (current sum ${round2(marksSum)})`
    );
  }
  if (passingScore > test.totalMarks) {
    problems.push("passingScore cannot exceed total marks");
  }
  for (const tq of test.questions) {
    const q = tq.question;
    if (q.status !== CONTENT_STATUS.PUBLISHED) {
      problems.push(`Question ${q.id} is not published`);
    }
    const gradable =
      q.options.some((option) => option.isCorrect) || q.correctNumeric !== null;
    if (!gradable) problems.push(`Question ${q.id} has no answer key`);
  }

  if (problems.length > 0) {
    throw ApiError.badRequest(
      "Test cannot be published yet",
      "TEST_NOT_READY",
      problems
    );
  }
};

export const updateTest = async (testId: string, input: UpdateTestInput) => {
  const before = await adminGetTest(testId);

  if (input.status !== undefined) {
    assertContentStatusTransition(before.status, input.status);
  }

  const status = input.status ?? before.status;
  const passingScore = input.passingScore ?? before.passingScore.toNumber();
  const availableFrom =
    input.availableFrom !== undefined
      ? input.availableFrom
      : before.availableFrom;
  const availableTo =
    input.availableTo !== undefined ? input.availableTo : before.availableTo;
  if (availableFrom && availableTo && availableFrom >= availableTo) {
    throw ApiError.badRequest(
      "availableFrom must be before availableTo",
      "INVALID_AVAILABILITY_WINDOW"
    );
  }

  if (status === CONTENT_STATUS.PUBLISHED) {
    await assertTestPublishable(testId, passingScore);
  }

  const gradingChanged =
    input.durationMinutes !== undefined || input.passingScore !== undefined;

  await prisma.test.update({
    where: { id: testId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.durationMinutes !== undefined
        ? { durationMinutes: input.durationMinutes }
        : {}),
      ...(input.passingScore !== undefined
        ? { passingScore: input.passingScore }
        : {}),
      ...(input.availableFrom !== undefined
        ? { availableFrom: input.availableFrom }
        : {}),
      ...(input.availableTo !== undefined
        ? { availableTo: input.availableTo }
        : {}),
      status,
      ...(gradingChanged ? { version: { increment: 1 } } : {}),
    },
  });

  const after = await adminGetTest(testId);
  return { before, after };
};

const assertTestEditable = (status: string) => {
  if (status === CONTENT_STATUS.PUBLISHED) {
    throw ApiError.conflict(
      "Move the test out of PUBLISHED before changing its questions",
      "TEST_PUBLISHED"
    );
  }
};

const lockTest = async (tx: Tx, testId: string) => {
  await advisoryLock(tx, `test-edit:${testId}`);
  const test = await tx.test.findUnique({
    where: { id: testId },
    select: { id: true, status: true, cmaPartId: true },
  });
  if (!test) throw ApiError.notFound("Test not found", "TEST_NOT_FOUND");
  assertTestEditable(test.status);
  return test;
};

export const attachTestQuestions = async (
  testId: string,
  input: AttachTestQuestionsInput
) => {
  await prisma.$transaction(async (tx) => {
    const test = await lockTest(tx, testId);

    const questions = await tx.question.findMany({
      where: { id: { in: input.questions.map((q) => q.questionId) } },
      select: {
        id: true,
        topic: { select: { subject: { select: { cmaPartId: true } } } },
      },
    });
    const found = new Map(questions.map((q) => [q.id, q]));
    for (const item of input.questions) {
      const question = found.get(item.questionId);
      if (!question) {
        throw ApiError.badRequest(
          `Question ${item.questionId} not found`,
          "QUESTION_NOT_FOUND"
        );
      }
      if (question.topic.subject.cmaPartId !== test.cmaPartId) {
        throw ApiError.badRequest(
          `Question ${item.questionId} belongs to a different CMA part`,
          "QUESTION_PART_MISMATCH"
        );
      }
    }

    const existing = await tx.testQuestion.findMany({
      where: { testId },
      select: { questionId: true, displayOrder: true },
    });
    const attachedIds = new Set(existing.map((row) => row.questionId));
    const usedOrders = new Set(existing.map((row) => row.displayOrder));

    for (const item of input.questions) {
      if (attachedIds.has(item.questionId)) {
        throw ApiError.conflict(
          `Question ${item.questionId} is already in this test`,
          "QUESTION_ALREADY_ATTACHED"
        );
      }
      if (item.displayOrder !== undefined) {
        if (usedOrders.has(item.displayOrder)) {
          throw ApiError.conflict(
            `displayOrder ${item.displayOrder} is already taken`,
            "DISPLAY_ORDER_TAKEN"
          );
        }
        usedOrders.add(item.displayOrder);
      }
    }

    let nextOrder = 1;
    const takeOrder = () => {
      while (usedOrders.has(nextOrder)) nextOrder += 1;
      usedOrders.add(nextOrder);
      return nextOrder;
    };

    await tx.testQuestion.createMany({
      data: input.questions.map((item) => ({
        testId,
        questionId: item.questionId,
        displayOrder: item.displayOrder ?? takeOrder(),
        marks: round2(item.marks),
      })),
    });
    await recomputeTestTotals(tx, testId);
  }, TX_OPTIONS);

  return adminGetTest(testId);
};

export const updateTestQuestion = async (
  testId: string,
  questionId: string,
  input: UpdateTestQuestionInput
) => {
  await prisma.$transaction(async (tx) => {
    await lockTest(tx, testId);

    const row = await tx.testQuestion.findUnique({
      where: { testId_questionId: { testId, questionId } },
      select: { id: true, displayOrder: true },
    });
    if (!row) {
      throw ApiError.notFound(
        "Question is not part of this test",
        "TEST_QUESTION_NOT_FOUND"
      );
    }

    if (
      input.displayOrder !== undefined &&
      input.displayOrder !== row.displayOrder
    ) {
      const clash = await tx.testQuestion.findUnique({
        where: {
          testId_displayOrder: { testId, displayOrder: input.displayOrder },
        },
        select: { id: true },
      });
      if (clash) {
        throw ApiError.conflict(
          `displayOrder ${input.displayOrder} is already taken`,
          "DISPLAY_ORDER_TAKEN"
        );
      }
    }

    await tx.testQuestion.update({
      where: { id: row.id },
      data: {
        ...(input.marks !== undefined ? { marks: round2(input.marks) } : {}),
        ...(input.displayOrder !== undefined
          ? { displayOrder: input.displayOrder }
          : {}),
      },
    });
    await recomputeTestTotals(tx, testId);
  }, TX_OPTIONS);

  return adminGetTest(testId);
};

export const detachTestQuestion = async (
  testId: string,
  questionId: string
) => {
  await prisma.$transaction(async (tx) => {
    await lockTest(tx, testId);

    const row = await tx.testQuestion.findUnique({
      where: { testId_questionId: { testId, questionId } },
      select: { id: true },
    });
    if (!row) {
      throw ApiError.notFound(
        "Question is not part of this test",
        "TEST_QUESTION_NOT_FOUND"
      );
    }

    const answers = await tx.testAttemptAnswer.count({
      where: { testQuestionId: row.id },
    });
    if (answers > 0) {
      throw ApiError.conflict(
        "Students have already answered this question in this test",
        "TEST_QUESTION_IN_USE"
      );
    }

    await tx.testQuestion.delete({ where: { id: row.id } });
    await recomputeTestTotals(tx, testId);
  }, TX_OPTIONS);

  return adminGetTest(testId);
};
