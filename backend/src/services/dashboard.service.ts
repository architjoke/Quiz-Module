import { Prisma } from "@prisma/client";
import { ApiError } from "../lib/ApiError.js";
import { prisma } from "../lib/prisma.js";
import { TEST_ATTEMPT_STATUS } from "../config/constants.js";
import { roundTo } from "../utils/number.utils.js";
import {
  buildPaginationMeta,
  getPagination,
  type Paginated,
} from "../utils/pagination.utils.js";
import type {
  MistakesQuery,
  WeakAreasQuery,
} from "../validators/dashboard.validators.js";
import { getOrRefreshReadiness } from "./readiness.service.js";
import {
  safeQuestionSelect,
  visibleQuestionWhere,
} from "./question.service.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const accuracyOf = (correct: number, total: number): number =>
  total > 0 ? roundTo((correct / total) * 100, 1) : 0;

// ─── Weak areas ──────────────────────────────────────────────────────────────

interface WeakAreaRow {
  topicId: string;
  topicTitle: string;
  subjectId: string;
  subjectTitle: string;
  attempts: number;
  correct: number;
}

/**
 * Per-topic accuracy across practice attempts and graded test answers.
 * Plain SQL (portable to any PostgreSQL / RDS) because Prisma cannot group by
 * a column of a related model.
 */
export const getWeakAreas = async (userId: string, query: WeakAreasQuery) => {
  const rows = await prisma.$queryRaw<WeakAreaRow[]>(Prisma.sql`
    WITH answered AS (
      SELECT q.topic_id, qa.is_correct
      FROM question_attempts qa
      JOIN questions q ON q.id = qa.question_id
      WHERE qa.user_id = ${userId}::uuid AND qa.is_correct IS NOT NULL
      UNION ALL
      SELECT q.topic_id, taa.is_correct
      FROM test_attempt_answers taa
      JOIN test_attempts ta ON ta.id = taa.test_attempt_id
      JOIN questions q ON q.id = taa.question_id
      WHERE ta.user_id = ${userId}::uuid AND taa.is_correct IS NOT NULL
    )
    SELECT
      t.id AS "topicId",
      t.title AS "topicTitle",
      s.id AS "subjectId",
      s.title AS "subjectTitle",
      COUNT(*)::int AS "attempts",
      SUM(CASE WHEN a.is_correct THEN 1 ELSE 0 END)::int AS "correct"
    FROM answered a
    JOIN topics t ON t.id = a.topic_id
    JOIN subjects s ON s.id = t.subject_id
    GROUP BY t.id, t.title, s.id, s.title
    HAVING COUNT(*) >= ${query.minAttempts}::int
      AND (SUM(CASE WHEN a.is_correct THEN 1 ELSE 0 END)::float8 / COUNT(*)::float8) * 100
          < ${query.threshold}::float8
    ORDER BY
      (SUM(CASE WHEN a.is_correct THEN 1 ELSE 0 END)::float8 / COUNT(*)::float8) ASC,
      COUNT(*) DESC
    LIMIT ${query.limit}::int
  `);

  return rows.map((row) => ({
    topic: { id: row.topicId, title: row.topicTitle },
    subject: { id: row.subjectId, title: row.subjectTitle },
    attempts: row.attempts,
    correct: row.correct,
    accuracy: accuracyOf(row.correct, row.attempts),
  }));
};

// ─── Summary ─────────────────────────────────────────────────────────────────

interface PracticeStatsRow {
  totalAttempts: number;
  correctAttempts: number;
  distinctQuestions: number;
}

interface TestStatsRow {
  completed: number;
  passed: number;
  averagePercentage: number;
  bestPercentage: number;
}

export const getSummary = async (userId: string) => {
  const [
    user,
    practiceRows,
    testRows,
    openMistakes,
    resolvedMistakes,
    recentAttempts,
    weakAreas,
    readiness,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        fullName: true,
        targetExamDate: true,
        weeklyStudyHours: true,
        selectedCmaPart: { select: { id: true, title: true, slug: true } },
      },
    }),
    prisma.$queryRaw<PracticeStatsRow[]>(Prisma.sql`
        SELECT
          COUNT(*)::int AS "totalAttempts",
          (COUNT(*) FILTER (WHERE is_correct = true))::int AS "correctAttempts",
          COUNT(DISTINCT question_id)::int AS "distinctQuestions"
        FROM question_attempts
        WHERE user_id = ${userId}::uuid
      `),
    prisma.$queryRaw<TestStatsRow[]>(Prisma.sql`
        SELECT
          COUNT(*)::int AS "completed",
          (COUNT(*) FILTER (WHERE ta.passed = true))::int AS "passed",
          COALESCE(
            AVG(
              ta.score
              / NULLIF(
                COALESCE((ta.test_snapshot->>'totalMarks')::numeric, t.total_marks),
                0
              )
              * 100
            ),
            0
          )::float8 AS "averagePercentage",
          COALESCE(
            MAX(
              ta.score
              / NULLIF(
                COALESCE((ta.test_snapshot->>'totalMarks')::numeric, t.total_marks),
                0
              )
              * 100
            ),
            0
          )::float8 AS "bestPercentage"
        FROM test_attempts ta
        JOIN tests t ON t.id = ta.test_id
        WHERE ta.user_id = ${userId}::uuid
          AND ta.status IN ('SCORED', 'REVIEWED')
      `),
    prisma.mistake.count({ where: { userId, resolved: false } }),
    prisma.mistake.count({ where: { userId, resolved: true } }),
    prisma.testAttempt.findMany({
      where: {
        userId,
        status: {
          in: [TEST_ATTEMPT_STATUS.SCORED, TEST_ATTEMPT_STATUS.REVIEWED],
        },
      },
      orderBy: { startedAt: "desc" },
      take: 5,
      select: {
        id: true,
        testId: true,
        submittedAt: true,
        score: true,
        passed: true,
        test: { select: { title: true, totalMarks: true } },
      },
    }),
    getWeakAreas(userId, { limit: 3, minAttempts: 1, threshold: 70 }),
    getOrRefreshReadiness(userId),
  ]);

  if (!user) throw ApiError.notFound("User not found", "USER_NOT_FOUND");

  const practice = practiceRows[0] ?? {
    totalAttempts: 0,
    correctAttempts: 0,
    distinctQuestions: 0,
  };
  const tests = testRows[0] ?? {
    completed: 0,
    passed: 0,
    averagePercentage: 0,
    bestPercentage: 0,
  };

  const todayUtc = Math.floor(Date.now() / DAY_MS) * DAY_MS;
  const daysUntilExam = user.targetExamDate
    ? Math.max(
        0,
        Math.ceil((user.targetExamDate.getTime() - todayUtc) / DAY_MS)
      )
    : null;

  return {
    profile: {
      fullName: user.fullName,
      selectedCmaPart: user.selectedCmaPart,
      targetExamDate: user.targetExamDate,
      daysUntilExam,
      weeklyStudyHours: user.weeklyStudyHours,
    },
    practice: {
      totalAttempts: practice.totalAttempts,
      correctAttempts: practice.correctAttempts,
      accuracy: accuracyOf(practice.correctAttempts, practice.totalAttempts),
      distinctQuestionsAttempted: practice.distinctQuestions,
    },
    tests: {
      completed: tests.completed,
      passed: tests.passed,
      averagePercentage: roundTo(tests.averagePercentage, 1),
      bestPercentage: roundTo(tests.bestPercentage, 1),
      recent: recentAttempts.map((attempt) => {
        const score = attempt.score?.toNumber() ?? 0;
        return {
          attemptId: attempt.id,
          testId: attempt.testId,
          title: attempt.test.title,
          submittedAt: attempt.submittedAt,
          score,
          totalMarks: attempt.test.totalMarks,
          percentage: accuracyOf(score, attempt.test.totalMarks),
          passed: attempt.passed ?? false,
        };
      }),
    },
    mistakes: { open: openMistakes, resolved: resolvedMistakes },
    weakAreas,
    readiness,
  };
};

// ─── Mistakes ────────────────────────────────────────────────────────────────

export const listMistakes = async (
  userId: string,
  query: MistakesQuery
): Promise<Paginated<unknown>> => {
  const pagination = getPagination(query);
  const where: Prisma.MistakeWhereInput = {
    userId,
    // Default to the open mistakes (what the student still needs to fix).
    resolved: query.resolved ?? false,
    ...(query.topicId ? { topicId: query.topicId } : {}),
  };

  const [rows, total] = await prisma.$transaction([
    prisma.mistake.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
      select: {
        id: true,
        resolved: true,
        resolvedAt: true,
        createdAt: true,
        errorType: true,
        selectedOptionId: true,
        topic: { select: { id: true, title: true } },
        question: {
          select: {
            id: true,
            questionType: true,
            questionText: true,
            // Safe to reveal: a mistake only exists after the student answered.
            explanation: true,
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
        },
      },
    }),
    prisma.mistake.count({ where }),
  ]);

  const items = rows.map(({ question, selectedOptionId, ...mistake }) => ({
    ...mistake,
    question: {
      id: question.id,
      questionType: question.questionType,
      questionText: question.questionText,
      explanation: question.explanation,
      options: question.options,
    },
    selectedOptionId,
    correctOptionId:
      question.options.find((option) => option.isCorrect)?.id ?? null,
  }));

  return { items, meta: buildPaginationMeta(pagination, total) };
};

// ─── Mistake actions ─────────────────────────────────────────────────────────

/** Ownership is enforced in the query itself (id + userId) so other users' ids look like 404s. */
const findOwnedMistake = async (userId: string, mistakeId: string) => {
  const mistake = await prisma.mistake.findFirst({
    where: { id: mistakeId, userId },
    select: { id: true, questionId: true, resolved: true, resolvedAt: true },
  });
  if (!mistake) {
    throw ApiError.notFound("Mistake not found", "MISTAKE_NOT_FOUND");
  }
  return mistake;
};

/** Marks a mistake as resolved. Idempotent. */
export const resolveMistake = async (userId: string, mistakeId: string) => {
  const mistake = await findOwnedMistake(userId, mistakeId);
  if (mistake.resolved) {
    return {
      id: mistake.id,
      resolved: true,
      resolvedAt: mistake.resolvedAt,
    };
  }

  const resolvedAt = new Date();
  await prisma.mistake.updateMany({
    where: { id: mistake.id, userId, resolved: false },
    data: { resolved: true, resolvedAt },
  });
  const updated = await findOwnedMistake(userId, mistake.id);
  return {
    id: updated.id,
    resolved: updated.resolved,
    resolvedAt: updated.resolvedAt,
  };
};

/**
 * Returns the mistake's question for another try. Uses the same safe projection
 * as the practice endpoints (no `isCorrect`, no explanation); the answer is
 * submitted via `POST /questions/:id/attempt`, which also closes the mistake.
 */
export const retryMistake = async (userId: string, mistakeId: string) => {
  const mistake = await findOwnedMistake(userId, mistakeId);

  const question = await prisma.question.findFirst({
    where: { AND: [visibleQuestionWhere, { id: mistake.questionId }] },
    select: safeQuestionSelect,
  });
  if (!question) {
    throw ApiError.notFound(
      "This question is no longer available",
      "QUESTION_UNAVAILABLE"
    );
  }

  return { mistakeId: mistake.id, resolved: mistake.resolved, question };
};
