import type { Prisma } from "@prisma/client";
import {
  CONTENT_STATUS,
  QUESTION_TYPES,
  TEST_ATTEMPT_STATUS,
} from "../config/constants.js";
import { ApiError } from "../lib/ApiError.js";
import { prisma } from "../lib/prisma.js";
import { gradeAnswer } from "../utils/grading.utils.js";
import {
  buildPaginationMeta,
  getPagination,
  type Paginated,
} from "../utils/pagination.utils.js";
import type {
  AdminListQuestionsQuery,
  CreateQuestionInput,
  SetQuestionStatusInput,
  UpdateQuestionInput,
} from "../validators/admin.question.validators.js";
import type {
  AttemptQuestionInput,
  ListQuestionsQuery,
} from "../validators/question.validators.js";
import { assertContentStatusTransition } from "./content-status.js";

/** Learner-visible questions: PUBLISHED and under an active CMA part. */
export const visibleQuestionWhere: Prisma.QuestionWhereInput = {
  status: CONTENT_STATUS.PUBLISHED,
  topic: { subject: { cmaPart: { isActive: true } } },
};

/**
 * Safe projection: options never include `isCorrect` and the explanation is
 * excluded. Both are only revealed by the attempt endpoint.
 */
export const safeQuestionSelect = {
  id: true,
  topicId: true,
  subtopicId: true,
  questionType: true,
  questionText: true,
  difficulty: true,
  version: true,
  topic: { select: { id: true, title: true } },
  options: {
    orderBy: { displayOrder: "asc" },
    select: { id: true, optionText: true, displayOrder: true },
  },
} satisfies Prisma.QuestionSelect;

export const listQuestions = async (
  query: ListQuestionsQuery
): Promise<Paginated<unknown>> => {
  const pagination = getPagination(query);

  const where: Prisma.QuestionWhereInput = {
    AND: [
      visibleQuestionWhere,
      {
        ...(query.topicId ? { topicId: query.topicId } : {}),
        ...(query.subtopicId ? { subtopicId: query.subtopicId } : {}),
        ...(query.difficulty ? { difficulty: query.difficulty } : {}),
        ...(query.questionType ? { questionType: query.questionType } : {}),
        ...(query.search
          ? { questionText: { contains: query.search, mode: "insensitive" } }
          : {}),
        ...(query.subjectId || query.cmaPartId
          ? {
              topic: {
                ...(query.subjectId ? { subjectId: query.subjectId } : {}),
                ...(query.cmaPartId
                  ? { subject: { cmaPartId: query.cmaPartId } }
                  : {}),
              },
            }
          : {}),
      },
    ],
  };

  const [items, total] = await prisma.$transaction([
    prisma.question.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
      select: safeQuestionSelect,
    }),
    prisma.question.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(pagination, total) };
};

export const getQuestion = async (questionId: string) => {
  const question = await prisma.question.findFirst({
    where: { AND: [visibleQuestionWhere, { id: questionId }] },
    select: safeQuestionSelect,
  });
  if (!question)
    throw ApiError.notFound("Question not found", "QUESTION_NOT_FOUND");
  return question;
};

/** Block practice attempts that would reveal answers for a live timed test. */
const assertNotInLiveTest = async (userId: string, questionId: string) => {
  const liveAttempts = await prisma.testAttempt.findMany({
    where: {
      userId,
      status: TEST_ATTEMPT_STATUS.IN_PROGRESS,
      expiresAt: { gt: new Date() },
    },
    select: { id: true, testSnapshot: true },
  });

  for (const attempt of liveAttempts) {
    const snapshot = attempt.testSnapshot as {
      questions?: Array<{ questionId?: string }>;
    } | null;
    const questionIds = snapshot?.questions?.map((q) => q.questionId) ?? [];
    if (questionIds.includes(questionId)) {
      throw ApiError.conflict(
        "This question is part of an in-progress timed test. Complete or wait for the test before practicing it.",
        "QUESTION_LOCKED_BY_TEST",
        { attemptId: attempt.id }
      );
    }
  }
};

export const attemptQuestion = async (
  userId: string,
  questionId: string,
  input: AttemptQuestionInput
) => {
  await assertNotInLiveTest(userId, questionId);

  const question = await prisma.question.findFirst({
    where: { AND: [visibleQuestionWhere, { id: questionId }] },
    select: {
      id: true,
      topicId: true,
      questionType: true,
      questionText: true,
      explanation: true,
      version: true,
      correctNumeric: true,
      numericTolerance: true,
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
  if (!question)
    throw ApiError.notFound("Question not found", "QUESTION_NOT_FOUND");

  const correctOption =
    question.options.find((option) => option.isCorrect) ?? null;
  const optionBased = question.options.length > 0;

  let isCorrect: boolean | null;
  if (optionBased) {
    if (!input.selectedOptionId) {
      throw ApiError.badRequest(
        "selectedOptionId is required for this question",
        "OPTION_REQUIRED"
      );
    }
    if (
      !question.options.some((option) => option.id === input.selectedOptionId)
    ) {
      throw ApiError.badRequest(
        "Selected option does not belong to this question",
        "INVALID_OPTION"
      );
    }
    if (!correctOption) {
      throw new ApiError(
        500,
        "Question has no correct option",
        "QUESTION_MISCONFIGURED"
      );
    }
    isCorrect = gradeAnswer(
      {
        correctOptionId: correctOption.id,
        correctNumeric: null,
        numericTolerance: null,
      },
      { selectedOptionId: input.selectedOptionId }
    );
  } else if (question.correctNumeric !== null) {
    if (input.numericAnswer === undefined) {
      throw ApiError.badRequest(
        "numericAnswer is required for this question",
        "NUMERIC_ANSWER_REQUIRED"
      );
    }
    isCorrect = gradeAnswer(
      {
        correctOptionId: null,
        correctNumeric: question.correctNumeric.toString(),
        numericTolerance: question.numericTolerance?.toString() ?? null,
      },
      { numericAnswer: input.numericAnswer }
    );
  } else {
    throw ApiError.badRequest(
      "This question cannot be answered through this endpoint",
      "QUESTION_NOT_ANSWERABLE"
    );
  }

  const attempt = await prisma.$transaction(async (tx) => {
    const created = await tx.questionAttempt.create({
      data: {
        userId,
        questionId: question.id,
        selectedOptionId: input.selectedOptionId ?? null,
        numericAnswer: input.numericAnswer ?? null,
        isCorrect,
        timeSpentSeconds: input.timeSpentSeconds ?? null,
        questionVersion: question.version,
        questionSnapshot: {
          questionText: question.questionText,
          questionType: question.questionType,
          options: question.options.map(({ id, optionText, displayOrder }) => ({
            id,
            optionText,
            displayOrder,
          })),
          correctOptionId: correctOption?.id ?? null,
        },
      },
      select: { id: true, attemptedAt: true },
    });

    const openMistake = await tx.mistake.findFirst({
      where: { userId, questionId: question.id, resolved: false },
      select: { id: true },
    });

    if (isCorrect === false) {
      if (openMistake) {
        await tx.mistake.update({
          where: { id: openMistake.id },
          data: {
            selectedOptionId: input.selectedOptionId ?? null,
            questionAttemptId: created.id,
          },
        });
      } else {
        await tx.mistake.create({
          data: {
            userId,
            questionId: question.id,
            topicId: question.topicId,
            selectedOptionId: input.selectedOptionId ?? null,
            questionAttemptId: created.id,
          },
        });
      }
    } else if (isCorrect === true && openMistake) {
      // Answering correctly closes the open mistake for this question.
      await tx.mistake.updateMany({
        where: { userId, questionId: question.id, resolved: false },
        data: { resolved: true, resolvedAt: new Date() },
      });
    }

    return created;
  });

  return {
    attemptId: attempt.id,
    attemptedAt: attempt.attemptedAt,
    questionId: question.id,
    isCorrect,
    selectedOptionId: input.selectedOptionId ?? null,
    numericAnswer: input.numericAnswer ?? null,
    correctOptionId: correctOption?.id ?? null,
    correctNumeric: question.correctNumeric?.toString() ?? null,
    explanation: question.explanation,
    topic: question.topic,
  };
};

// ─── Admin authoring ─────────────────────────────────────────────────────────
// These return answer keys; they are only reachable through the `/admin` router.

const questionAdminSelect = {
  id: true,
  topicId: true,
  subtopicId: true,
  questionType: true,
  questionText: true,
  explanation: true,
  difficulty: true,
  status: true,
  version: true,
  correctNumeric: true,
  numericTolerance: true,
  createdById: true,
  approvedById: true,
  createdAt: true,
  updatedAt: true,
  topic: { select: { id: true, title: true } },
  options: {
    orderBy: { displayOrder: "asc" },
    select: {
      id: true,
      optionText: true,
      isCorrect: true,
      displayOrder: true,
    },
  },
} satisfies Prisma.QuestionSelect;

type OptionDraft = { isCorrect: boolean };

/**
 * A question is either option-based (exactly one correct option) or numeric
 * (correctNumeric), matching how `attemptQuestion` and test grading read it.
 */
const assertQuestionConfig = (config: {
  questionType: string;
  options: OptionDraft[];
  correctNumeric: number | null;
  numericTolerance: number | null;
}) => {
  const hasOptions = config.options.length > 0;
  const hasNumeric = config.correctNumeric !== null;
  const fail = (message: string) => {
    throw ApiError.badRequest(message, "INVALID_QUESTION_CONFIG");
  };

  if (hasOptions && hasNumeric) {
    fail("A question cannot have both options and a numeric answer");
  }
  if (!hasNumeric && config.numericTolerance !== null) {
    fail("numericTolerance requires correctNumeric");
  }

  const requireOptions = () => {
    if (config.options.length < 2) fail("At least two options are required");
    const correct = config.options.filter((option) => option.isCorrect).length;
    if (correct !== 1) fail("Exactly one option must be marked correct");
  };

  switch (config.questionType) {
    case QUESTION_TYPES.MCQ:
      requireOptions();
      break;
    case QUESTION_TYPES.NUMERIC:
    case QUESTION_TYPES.CALCULATION:
      if (!hasNumeric) fail("correctNumeric is required for numeric questions");
      break;
    default:
      if (!hasOptions && !hasNumeric) {
        fail("Provide either options or correctNumeric");
      }
      if (hasOptions) requireOptions();
  }
};

const assertTopicAndSubtopic = async (
  topicId: string,
  subtopicId: string | null
) => {
  const topic = await prisma.topic.findUnique({
    where: { id: topicId },
    select: { id: true },
  });
  if (!topic) throw ApiError.notFound("Topic not found", "TOPIC_NOT_FOUND");

  if (subtopicId) {
    const subtopic = await prisma.subtopic.findFirst({
      where: { id: subtopicId, topicId },
      select: { id: true },
    });
    if (!subtopic) {
      throw ApiError.badRequest(
        "Subtopic does not belong to the topic",
        "SUBTOPIC_TOPIC_MISMATCH"
      );
    }
  }
};

export const adminListQuestions = async (
  query: AdminListQuestionsQuery
): Promise<Paginated<unknown>> => {
  const pagination = getPagination(query);
  const where: Prisma.QuestionWhereInput = {
    ...(query.topicId ? { topicId: query.topicId } : {}),
    ...(query.subtopicId ? { subtopicId: query.subtopicId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.difficulty ? { difficulty: query.difficulty } : {}),
    ...(query.questionType ? { questionType: query.questionType } : {}),
    ...(query.search
      ? { questionText: { contains: query.search, mode: "insensitive" } }
      : {}),
    ...(query.subjectId || query.cmaPartId
      ? {
          topic: {
            ...(query.subjectId ? { subjectId: query.subjectId } : {}),
            ...(query.cmaPartId
              ? { subject: { cmaPartId: query.cmaPartId } }
              : {}),
          },
        }
      : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.question.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
      select: questionAdminSelect,
    }),
    prisma.question.count({ where }),
  ]);
  return { items, meta: buildPaginationMeta(pagination, total) };
};

export const adminGetQuestion = async (questionId: string) => {
  const question = await prisma.question.findUnique({
    where: { id: questionId },
    select: questionAdminSelect,
  });
  if (!question) {
    throw ApiError.notFound("Question not found", "QUESTION_NOT_FOUND");
  }
  return question;
};

export const createQuestion = async (
  actorId: string,
  input: CreateQuestionInput
) => {
  const subtopicId = input.subtopicId ?? null;
  const options = input.options ?? [];
  const correctNumeric = input.correctNumeric ?? null;
  const numericTolerance = input.numericTolerance ?? null;

  await assertTopicAndSubtopic(input.topicId, subtopicId);
  assertQuestionConfig({
    questionType: input.questionType,
    options,
    correctNumeric,
    numericTolerance,
  });

  const status = input.status ?? CONTENT_STATUS.DRAFT;
  assertContentStatusTransition(CONTENT_STATUS.DRAFT, status);

  return prisma.question.create({
    data: {
      topicId: input.topicId,
      subtopicId,
      questionType: input.questionType,
      questionText: input.questionText,
      explanation: input.explanation ?? null,
      difficulty: input.difficulty,
      status,
      correctNumeric,
      numericTolerance,
      createdById: actorId,
      approvedById: status === CONTENT_STATUS.PUBLISHED ? actorId : null,
      options: {
        create: options.map((option, index) => ({
          optionText: option.optionText,
          isCorrect: option.isCorrect,
          displayOrder: option.displayOrder ?? index,
        })),
      },
    },
    select: questionAdminSelect,
  });
};

/** Shift applied to existing options while reordering so the unique (question, order) never collides. */
const ORDER_SHIFT = 100_000;

export const updateQuestion = async (
  actorId: string,
  questionId: string,
  input: UpdateQuestionInput
) => {
  const before = await adminGetQuestion(questionId);

  const topicId = input.topicId ?? before.topicId;
  const subtopicId =
    input.subtopicId !== undefined ? input.subtopicId : before.subtopicId;
  const questionType = input.questionType ?? before.questionType;
  const correctNumeric =
    input.correctNumeric !== undefined
      ? input.correctNumeric
      : (before.correctNumeric?.toNumber() ?? null);
  const numericTolerance =
    input.numericTolerance !== undefined
      ? input.numericTolerance
      : (before.numericTolerance?.toNumber() ?? null);
  const effectiveOptions = input.options ?? before.options;
  const status = input.status ?? before.status;

  if (input.status !== undefined) {
    assertContentStatusTransition(before.status, input.status);
  }
  if (input.topicId !== undefined || input.subtopicId !== undefined) {
    await assertTopicAndSubtopic(topicId, subtopicId);
  }

  const configTouched =
    input.options !== undefined ||
    input.questionType !== undefined ||
    input.correctNumeric !== undefined ||
    input.numericTolerance !== undefined;
  if (configTouched || status === CONTENT_STATUS.PUBLISHED) {
    assertQuestionConfig({
      questionType,
      options: effectiveOptions,
      correctNumeric,
      numericTolerance,
    });
  }

  const existingIds = new Set(before.options.map((option) => option.id));
  const keptIds = new Set<string>();
  if (input.options) {
    for (const option of input.options) {
      if (option.id) {
        if (!existingIds.has(option.id)) {
          throw ApiError.badRequest(
            "Option does not belong to this question",
            "INVALID_OPTION_ID"
          );
        }
        keptIds.add(option.id);
      }
    }
    const removedIds = [...existingIds].filter((id) => !keptIds.has(id));
    if (removedIds.length > 0) {
      const [attempts, testAnswers] = await Promise.all([
        prisma.questionAttempt.count({
          where: { selectedOptionId: { in: removedIds } },
        }),
        prisma.testAttemptAnswer.count({
          where: { selectedOptionId: { in: removedIds } },
        }),
      ]);
      if (attempts + testAnswers > 0) {
        throw ApiError.conflict(
          "Options that students have already selected cannot be removed; edit them in place instead",
          "OPTION_IN_USE"
        );
      }
    }
  }

  const contentChanged = Object.keys(input).some((key) => key !== "status");
  const becomesPublished =
    status === CONTENT_STATUS.PUBLISHED &&
    before.status !== CONTENT_STATUS.PUBLISHED;

  await prisma.$transaction(
    async (tx) => {
      if (input.options) {
        const removedIds = [...existingIds].filter((id) => !keptIds.has(id));
        if (removedIds.length > 0) {
          await tx.questionOption.deleteMany({
            where: { id: { in: removedIds }, questionId },
          });
        }
        await tx.questionOption.updateMany({
          where: { questionId },
          data: { displayOrder: { increment: ORDER_SHIFT } },
        });
        for (const [index, option] of input.options.entries()) {
          const displayOrder = option.displayOrder ?? index;
          if (option.id) {
            await tx.questionOption.update({
              where: { id: option.id },
              data: {
                optionText: option.optionText,
                isCorrect: option.isCorrect,
                displayOrder,
              },
            });
          } else {
            await tx.questionOption.create({
              data: {
                questionId,
                optionText: option.optionText,
                isCorrect: option.isCorrect,
                displayOrder,
              },
            });
          }
        }
      }

      await tx.question.update({
        where: { id: questionId },
        data: {
          topicId,
          subtopicId,
          questionType,
          ...(input.questionText !== undefined
            ? { questionText: input.questionText }
            : {}),
          ...(input.explanation !== undefined
            ? { explanation: input.explanation }
            : {}),
          ...(input.difficulty !== undefined
            ? { difficulty: input.difficulty }
            : {}),
          status,
          correctNumeric,
          numericTolerance,
          ...(becomesPublished ? { approvedById: actorId } : {}),
          // Answer-affecting edit: bump the version used in attempt snapshots.
          ...(contentChanged ? { version: { increment: 1 } } : {}),
        },
      });
    },
    { timeout: 30_000, maxWait: 10_000 }
  );

  const after = await adminGetQuestion(questionId);
  return { before, after };
};

/** Lifecycle-only change (e.g. publish). Publishing re-validates the answer key. */
export const setQuestionStatus = (
  actorId: string,
  questionId: string,
  input: SetQuestionStatusInput
) => updateQuestion(actorId, questionId, { status: input.status });
