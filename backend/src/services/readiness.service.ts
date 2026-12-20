import { Prisma } from "@prisma/client";
import { CONTENT_STATUS } from "../config/constants.js";
import { prisma } from "../lib/prisma.js";
import { roundTo } from "../utils/number.utils.js";

export const READINESS_CALCULATION_VERSION = "v1";

/** A stored score newer than this is reused instead of recomputing on every dashboard load. */
const REUSE_WINDOW_MS = 15 * 60 * 1000;

// Component weights. Practice/test weights are renormalised when the learner
// has no data for one of them; the score is 0 when there is no activity at all.
const WEIGHTS = {
  practice: 0.3,
  tests: 0.35,
  mistakes: 0.15,
  coverage: 0.2,
} as const;

interface ActivityRow {
  practiceAttempts: number;
  practiceCorrect: number;
  practiceDistinct: number;
}

interface TestRow {
  completed: number;
  averagePercentage: number;
}

export interface ReadinessInputs {
  practiceAccuracy: number | null;
  practiceAttempts: number;
  testAveragePercentage: number | null;
  testsCompleted: number;
  openMistakes: number;
  resolvedMistakes: number;
  mistakeResolutionRate: number;
  coveragePct: number;
  questionsAttempted: number;
  questionsAvailable: number;
}

const serialize = (row: {
  id: string;
  score: Prisma.Decimal;
  calculationVersion: string;
  inputs: Prisma.JsonValue;
  createdAt: Date;
}) => ({
  id: row.id,
  score: row.score.toNumber(),
  calculationVersion: row.calculationVersion,
  inputs: row.inputs,
  calculatedAt: row.createdAt,
});

export type ReadinessSnapshot = ReturnType<typeof serialize>;

export const getLatestReadiness = async (
  userId: string
): Promise<ReadinessSnapshot | null> => {
  const row = await prisma.readinessScore.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
  return row ? serialize(row) : null;
};

const gatherInputs = async (userId: string): Promise<ReadinessInputs> => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { selectedCmaPartId: true },
  });
  const partId = user?.selectedCmaPartId ?? null;

  const [activityRows, testRows, openMistakes, resolvedMistakes, available] =
    await Promise.all([
      prisma.$queryRaw<ActivityRow[]>(Prisma.sql`
        SELECT
          COUNT(*)::int AS "practiceAttempts",
          (COUNT(*) FILTER (WHERE is_correct = true))::int AS "practiceCorrect",
          COUNT(DISTINCT question_id)::int AS "practiceDistinct"
        FROM question_attempts
        WHERE user_id = ${userId}::uuid AND is_correct IS NOT NULL
      `),
      prisma.$queryRaw<TestRow[]>(Prisma.sql`
        SELECT
          COUNT(*)::int AS "completed",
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
          )::float8 AS "averagePercentage"
        FROM test_attempts ta
        JOIN tests t ON t.id = ta.test_id
        WHERE ta.user_id = ${userId}::uuid
          AND ta.status IN ('SCORED', 'REVIEWED')
      `),
      prisma.mistake.count({ where: { userId, resolved: false } }),
      prisma.mistake.count({ where: { userId, resolved: true } }),
      prisma.question.count({
        where: {
          status: CONTENT_STATUS.PUBLISHED,
          topic: {
            subject: {
              cmaPart: partId
                ? { id: partId, isActive: true }
                : { isActive: true },
            },
          },
        },
      }),
    ]);

  const activity = activityRows[0] ?? {
    practiceAttempts: 0,
    practiceCorrect: 0,
    practiceDistinct: 0,
  };
  const tests = testRows[0] ?? { completed: 0, averagePercentage: 0 };

  // Distinct published questions (in scope) the learner has answered at least once.
  const attemptedGroups = await prisma.questionAttempt.groupBy({
    by: ["questionId"],
    where: {
      userId,
      question: {
        status: CONTENT_STATUS.PUBLISHED,
        topic: {
          subject: {
            cmaPart: partId
              ? { id: partId, isActive: true }
              : { isActive: true },
          },
        },
      },
    },
  });
  const questionsAttempted = attemptedGroups.length;

  const totalMistakes = openMistakes + resolvedMistakes;
  const hasActivity = activity.practiceAttempts > 0 || tests.completed > 0;
  const mistakeResolutionRate =
    totalMistakes > 0
      ? (resolvedMistakes / totalMistakes) * 100
      : hasActivity
        ? 100
        : 0;

  return {
    practiceAccuracy:
      activity.practiceAttempts > 0
        ? roundTo(
            (activity.practiceCorrect / activity.practiceAttempts) * 100,
            2
          )
        : null,
    practiceAttempts: activity.practiceAttempts,
    testAveragePercentage:
      tests.completed > 0 ? roundTo(tests.averagePercentage, 2) : null,
    testsCompleted: tests.completed,
    openMistakes,
    resolvedMistakes,
    mistakeResolutionRate: roundTo(mistakeResolutionRate, 2),
    coveragePct:
      available > 0
        ? roundTo(Math.min(1, questionsAttempted / available) * 100, 2)
        : 0,
    questionsAttempted,
    questionsAvailable: available,
  };
};

export const scoreFromInputs = (inputs: ReadinessInputs): number => {
  const hasPractice = inputs.practiceAccuracy !== null;
  const hasTests = inputs.testAveragePercentage !== null;
  if (!hasPractice && !hasTests) return 0;

  const performanceWeight =
    (hasPractice ? WEIGHTS.practice : 0) + (hasTests ? WEIGHTS.tests : 0);
  const targetPerformanceWeight = WEIGHTS.practice + WEIGHTS.tests;
  // Scale performance weights so missing data does not drag the score to 0.
  const scale = targetPerformanceWeight / performanceWeight;

  const raw =
    (hasPractice ? WEIGHTS.practice * scale * inputs.practiceAccuracy! : 0) +
    (hasTests ? WEIGHTS.tests * scale * inputs.testAveragePercentage! : 0) +
    WEIGHTS.mistakes * inputs.mistakeResolutionRate +
    WEIGHTS.coverage * inputs.coveragePct;

  return roundTo(Math.max(0, Math.min(100, raw)), 2);
};

/** Computes a fresh readiness score and persists it. */
export const computeAndStoreReadiness = async (
  userId: string
): Promise<ReadinessSnapshot> => {
  const inputs = await gatherInputs(userId);
  const score = scoreFromInputs(inputs);

  const row = await prisma.readinessScore.create({
    data: {
      userId,
      score,
      calculationVersion: READINESS_CALCULATION_VERSION,
      inputs: inputs as unknown as Prisma.InputJsonObject,
    },
  });
  return serialize(row);
};

/** Latest score, recomputed only when missing, stale or `force` is set. */
export const getOrRefreshReadiness = async (
  userId: string,
  options: { force?: boolean } = {}
): Promise<ReadinessSnapshot> => {
  if (!options.force) {
    const latest = await getLatestReadiness(userId);
    if (
      latest &&
      latest.calculationVersion === READINESS_CALCULATION_VERSION &&
      Date.now() - latest.calculatedAt.getTime() < REUSE_WINDOW_MS
    ) {
      return latest;
    }
  }
  return computeAndStoreReadiness(userId);
};
