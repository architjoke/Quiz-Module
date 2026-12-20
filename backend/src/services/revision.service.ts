import type { Prisma } from "@prisma/client";
import { CONTENT_STATUS } from "../config/constants.js";
import { logger } from "../config/logger.js";
import { ApiError } from "../lib/ApiError.js";
import { prisma } from "../lib/prisma.js";
import { clamp } from "../utils/number.utils.js";
import type { UpdateRevisionTaskInput } from "../validators/revision.validators.js";
import { getWeakAreas } from "./dashboard.service.js";
import { createNotification } from "./notification.service.js";
import { computeAndStoreReadiness } from "./readiness.service.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const PUBLISHED = CONTENT_STATUS.PUBLISHED;

/** Planning horizon when no (future) exam date is set, and the upper bound otherwise. */
const MAX_HORIZON_DAYS = 14;
const DEFAULT_WEEKLY_HOURS = 10;
const MINUTES_PER_TASK = 45;
const MAX_TOPICS = 10;
const WEAK_THRESHOLD = 70;

const startOfUtcDay = (date: Date): Date =>
  new Date(Math.floor(date.getTime() / DAY_MS) * DAY_MS);

type TaskType =
  | "READ_NOTES"
  | "PRACTICE_MCQ"
  | "REVISE_FLASHCARDS"
  | "REVISE_FORMULA"
  | "TAKE_MOCK_TEST"
  | "REVIEW_MISTAKES";

interface Candidate {
  topicId: string;
  taskType: TaskType;
  questionId: string | null;
}

const taskSelect = {
  id: true,
  topicId: true,
  questionId: true,
  taskType: true,
  scheduledFor: true,
  status: true,
  completedAt: true,
  topic: { select: { id: true, title: true } },
} satisfies Prisma.RevisionTaskSelect;

const planInclude = {
  tasks: {
    orderBy: [{ scheduledFor: "asc" }, { id: "asc" }],
    select: taskSelect,
  },
} satisfies Prisma.RevisionPlanInclude;

// ─── Read ────────────────────────────────────────────────────────────────────

/** The learner's current ACTIVE plan with its tasks, or `null`. */
export const getActivePlan = async (userId: string) =>
  prisma.revisionPlan.findFirst({
    where: { userId, status: "ACTIVE" },
    orderBy: { generatedAt: "desc" },
    include: planInclude,
  });

// ─── Generate ────────────────────────────────────────────────────────────────

const gatherCandidates = async (
  userId: string,
  selectedCmaPartId: string | null
): Promise<{ candidates: Candidate[]; firstTopicId: string | null }> => {
  const [weakAreas, mistakeGroups] = await Promise.all([
    getWeakAreas(userId, {
      limit: MAX_TOPICS,
      minAttempts: 1,
      threshold: WEAK_THRESHOLD,
    }),
    prisma.mistake.groupBy({
      by: ["topicId"],
      where: { userId, resolved: false },
      _count: { _all: true },
      orderBy: { _count: { topicId: "desc" } },
      take: MAX_TOPICS,
    }),
  ]);

  // Priority: weakest topics first, then topics that only have open mistakes.
  const topicOrder: string[] = [];
  const addTopic = (topicId: string) => {
    if (!topicOrder.includes(topicId) && topicOrder.length < MAX_TOPICS) {
      topicOrder.push(topicId);
    }
  };
  weakAreas.forEach((area) => addTopic(area.topic.id));
  mistakeGroups.forEach((group) => addTopic(group.topicId));

  // Brand-new learner: fall back to the first unfinished topics of their part.
  if (topicOrder.length === 0) {
    const fallback = await prisma.topic.findMany({
      where: {
        subject: {
          cmaPart: selectedCmaPartId
            ? { id: selectedCmaPartId, isActive: true }
            : { isActive: true },
        },
        topicProgress: {
          none: { userId, completionPct: { gte: 100 } },
        },
      },
      orderBy: [
        { subject: { sortOrder: "asc" } },
        { sortOrder: "asc" },
        { id: "asc" },
      ],
      take: 5,
      select: { id: true },
    });
    fallback.forEach((topic) => addTopic(topic.id));
  }

  if (topicOrder.length === 0) return { candidates: [], firstTopicId: null };

  const topicWhere = { topicId: { in: topicOrder }, status: PUBLISHED };
  const [notes, flashcards, formulas, questions, progress, openMistakes] =
    await Promise.all([
      prisma.note.groupBy({ by: ["topicId"], where: topicWhere }),
      prisma.flashcard.groupBy({ by: ["topicId"], where: topicWhere }),
      prisma.formula.groupBy({ by: ["topicId"], where: topicWhere }),
      prisma.question.groupBy({ by: ["topicId"], where: topicWhere }),
      prisma.topicProgress.findMany({
        where: { userId, topicId: { in: topicOrder } },
        select: { topicId: true, notesCompleted: true },
      }),
      prisma.mistake.findMany({
        where: { userId, resolved: false, topicId: { in: topicOrder } },
        orderBy: { createdAt: "desc" },
        select: { topicId: true, questionId: true },
      }),
    ]);

  const hasNotes = new Set(notes.map((row) => row.topicId));
  const hasFlashcards = new Set(flashcards.map((row) => row.topicId));
  const hasFormulas = new Set(formulas.map((row) => row.topicId));
  const hasQuestions = new Set(questions.map((row) => row.topicId));
  const notesDone = new Set(
    progress.filter((row) => row.notesCompleted).map((row) => row.topicId)
  );
  const latestMistakeQuestion = new Map<string, string>();
  for (const mistake of openMistakes) {
    if (!latestMistakeQuestion.has(mistake.topicId)) {
      latestMistakeQuestion.set(mistake.topicId, mistake.questionId);
    }
  }

  const candidates: Candidate[] = [];
  for (const topicId of topicOrder) {
    const mistakeQuestion = latestMistakeQuestion.get(topicId);
    if (mistakeQuestion) {
      candidates.push({
        topicId,
        taskType: "REVIEW_MISTAKES",
        questionId: mistakeQuestion,
      });
    }
    if (hasQuestions.has(topicId)) {
      candidates.push({ topicId, taskType: "PRACTICE_MCQ", questionId: null });
    }
    if (hasNotes.has(topicId) && !notesDone.has(topicId)) {
      candidates.push({ topicId, taskType: "READ_NOTES", questionId: null });
    }
    if (hasFlashcards.has(topicId)) {
      candidates.push({
        topicId,
        taskType: "REVISE_FLASHCARDS",
        questionId: null,
      });
    }
    if (hasFormulas.has(topicId)) {
      candidates.push({
        topicId,
        taskType: "REVISE_FORMULA",
        questionId: null,
      });
    }
  }

  return { candidates, firstTopicId: topicOrder[0] ?? null };
};

/**
 * Regenerates the learner's plan: archives the current ACTIVE plan and builds a
 * new one from weak areas, open mistakes and the profile's exam date / weekly hours.
 */
export const generatePlan = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      targetExamDate: true,
      weeklyStudyHours: true,
      selectedCmaPartId: true,
    },
  });
  if (!user) throw ApiError.notFound("User not found", "USER_NOT_FOUND");

  const today = startOfUtcDay(new Date());
  const examDate = user.targetExamDate;

  let horizonDays = MAX_HORIZON_DAYS;
  if (examDate && examDate.getTime() >= today.getTime()) {
    const daysUntilExam = Math.ceil(
      (examDate.getTime() - today.getTime()) / DAY_MS
    );
    horizonDays = clamp(daysUntilExam, 1, MAX_HORIZON_DAYS);
  }

  const weeklyHours = user.weeklyStudyHours ?? DEFAULT_WEEKLY_HOURS;
  const tasksPerDay = clamp(
    Math.round(((weeklyHours / 7) * 60) / MINUTES_PER_TASK),
    1,
    8
  );

  const { candidates, firstTopicId } = await gatherCandidates(
    userId,
    user.selectedCmaPartId
  );

  const publishedTest = firstTopicId
    ? await prisma.test.findFirst({
        where: {
          status: PUBLISHED,
          cmaPart: user.selectedCmaPartId
            ? { id: user.selectedCmaPartId, isActive: true }
            : { isActive: true },
        },
        select: { id: true },
      })
    : null;

  const capacity = horizonDays * tasksPerDay;
  const studyCapacity = publishedTest ? Math.max(0, capacity - 1) : capacity;
  const scheduled = candidates.slice(0, studyCapacity);

  const taskRows: Prisma.RevisionTaskCreateManyInput[] = scheduled.map(
    (candidate, index) => ({
      revisionPlanId: "", // filled in below
      topicId: candidate.topicId,
      questionId: candidate.questionId,
      taskType: candidate.taskType,
      scheduledFor: new Date(
        today.getTime() +
          Math.min(Math.floor(index / tasksPerDay), horizonDays - 1) * DAY_MS
      ),
      status: "PENDING",
    })
  );
  if (publishedTest && firstTopicId) {
    taskRows.push({
      revisionPlanId: "",
      topicId: firstTopicId,
      questionId: null,
      taskType: "TAKE_MOCK_TEST",
      scheduledFor: new Date(today.getTime() + (horizonDays - 1) * DAY_MS),
      status: "PENDING",
    });
  }

  const planId = await prisma.$transaction(
    async (tx) => {
      // Serialise concurrent regenerations for the same learner.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`revision-plan:${userId}`}::text, 0))`;

      await tx.revisionPlan.updateMany({
        where: { userId, status: "ACTIVE" },
        data: { status: "ARCHIVED" },
      });

      const plan = await tx.revisionPlan.create({
        data: { userId, targetExamDate: examDate, status: "ACTIVE" },
        select: { id: true },
      });

      if (taskRows.length > 0) {
        await tx.revisionTask.createMany({
          data: taskRows.map((row) => ({ ...row, revisionPlanId: plan.id })),
        });
      }
      return plan.id;
    },
    { timeout: 30_000, maxWait: 10_000 }
  );

  await createNotification({
    userId,
    type: "REVISION_PLAN_READY",
    title: "Your revision plan is ready",
    body:
      taskRows.length > 0
        ? `We scheduled ${taskRows.length} revision task${taskRows.length === 1 ? "" : "s"} over the next ${horizonDays} day${horizonDays === 1 ? "" : "s"}, focused on your weak areas and open mistakes.`
        : "There is nothing to revise yet. Practice some questions and regenerate your plan.",
  });

  try {
    await computeAndStoreReadiness(userId);
  } catch (error) {
    logger.error("Readiness refresh after revision plan failed", {
      userId,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  return prisma.revisionPlan.findUniqueOrThrow({
    where: { id: planId },
    include: planInclude,
  });
};

// ─── Update task ─────────────────────────────────────────────────────────────

export const updateTask = async (
  userId: string,
  taskId: string,
  input: UpdateRevisionTaskInput
) => {
  // Ownership via the plan relation: other users' task ids resolve to 404.
  const task = await prisma.revisionTask.findFirst({
    where: { id: taskId, revisionPlan: { userId } },
    select: {
      id: true,
      revisionPlanId: true,
      revisionPlan: { select: { status: true } },
    },
  });
  if (!task) {
    throw ApiError.notFound("Revision task not found", "TASK_NOT_FOUND");
  }
  if (task.revisionPlan.status !== "ACTIVE") {
    throw ApiError.conflict(
      "This revision plan is no longer active",
      "PLAN_NOT_ACTIVE"
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.revisionTask.update({
      where: { id: task.id },
      data: {
        status: input.status,
        completedAt: input.status === "COMPLETED" ? new Date() : null,
      },
      select: taskSelect,
    });

    const remaining = await tx.revisionTask.count({
      where: {
        revisionPlanId: task.revisionPlanId,
        status: { in: ["PENDING", "RESCHEDULED"] },
      },
    });
    const planCompleted = remaining === 0;
    if (planCompleted) {
      await tx.revisionPlan.update({
        where: { id: task.revisionPlanId },
        data: { status: "COMPLETED" },
      });
    }

    return { task: updated, planCompleted };
  });
};
