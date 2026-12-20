import { CONTENT_STATUS } from "../config/constants.js";
import { ApiError } from "../lib/ApiError.js";
import { prisma } from "../lib/prisma.js";
import { roundTo } from "../utils/number.utils.js";
import type {
  UpdateFlashcardProgressInput,
  UpdateTopicProgressInput,
} from "../validators/progress.validators.js";
import { assertTopicAccessible } from "./catalog.service.js";

const PUBLISHED = CONTENT_STATUS.PUBLISHED;

// Weights of each learning activity in a topic's completion percentage.
const WEIGHTS = { notes: 40, flashcards: 30, practice: 30 } as const;

/**
 * Completion % for one topic: notes read flag, share of flashcards marked known
 * and share of published questions practiced. Activities that have no published
 * content in the topic are excluded so the topic can still reach 100%.
 */
const computeCompletionPct = async (
  userId: string,
  topicId: string,
  notesCompleted: boolean
): Promise<number> => {
  const [flashcardTotal, flashcardKnown, questionTotal, practicedQuestions] =
    await Promise.all([
      prisma.flashcard.count({ where: { topicId, status: PUBLISHED } }),
      prisma.flashcardProgress.count({
        where: {
          userId,
          known: true,
          flashcard: { topicId, status: PUBLISHED },
        },
      }),
      prisma.question.count({ where: { topicId, status: PUBLISHED } }),
      prisma.questionAttempt.groupBy({
        by: ["questionId"],
        where: { userId, question: { topicId, status: PUBLISHED } },
      }),
    ]);

  let weight = WEIGHTS.notes;
  let earned = notesCompleted ? WEIGHTS.notes : 0;

  if (flashcardTotal > 0) {
    weight += WEIGHTS.flashcards;
    earned += WEIGHTS.flashcards * Math.min(1, flashcardKnown / flashcardTotal);
  }
  if (questionTotal > 0) {
    weight += WEIGHTS.practice;
    earned +=
      WEIGHTS.practice * Math.min(1, practicedQuestions.length / questionTotal);
  }

  return roundTo((earned / weight) * 100, 2);
};

const topicProgressSelect = {
  topicId: true,
  notesCompleted: true,
  completionPct: true,
  lastStudiedAt: true,
  updatedAt: true,
} as const;

const serializeTopicProgress = (row: {
  topicId: string;
  notesCompleted: boolean;
  completionPct: { toNumber(): number };
  lastStudiedAt: Date | null;
  updatedAt: Date;
}) => ({
  topicId: row.topicId,
  notesCompleted: row.notesCompleted,
  completionPct: row.completionPct.toNumber(),
  lastStudiedAt: row.lastStudiedAt,
  updatedAt: row.updatedAt,
});

/** Recomputes and stores completion for a topic, preserving the notes flag. */
const syncTopicProgress = async (
  userId: string,
  topicId: string,
  notesCompleted?: boolean
) => {
  const existing = await prisma.topicProgress.findUnique({
    where: { userId_topicId: { userId, topicId } },
    select: { notesCompleted: true },
  });
  const notes = notesCompleted ?? existing?.notesCompleted ?? false;
  const completionPct = await computeCompletionPct(userId, topicId, notes);
  const now = new Date();

  return prisma.topicProgress.upsert({
    where: { userId_topicId: { userId, topicId } },
    create: {
      userId,
      topicId,
      notesCompleted: notes,
      completionPct,
      lastStudiedAt: now,
    },
    update: { notesCompleted: notes, completionPct, lastStudiedAt: now },
    select: topicProgressSelect,
  });
};

export const updateTopicProgress = async (
  userId: string,
  topicId: string,
  input: UpdateTopicProgressInput
) => {
  await assertTopicAccessible(topicId);
  const row = await syncTopicProgress(userId, topicId, input.notesCompleted);
  return serializeTopicProgress(row);
};

export const updateFlashcardProgress = async (
  userId: string,
  flashcardId: string,
  input: UpdateFlashcardProgressInput
) => {
  const flashcard = await prisma.flashcard.findFirst({
    where: {
      id: flashcardId,
      status: PUBLISHED,
      topic: { subject: { cmaPart: { isActive: true } } },
    },
    select: { id: true, topicId: true },
  });
  if (!flashcard) {
    throw ApiError.notFound("Flashcard not found", "FLASHCARD_NOT_FOUND");
  }

  const now = new Date();
  const progress = await prisma.flashcardProgress.upsert({
    where: { userId_flashcardId: { userId, flashcardId } },
    create: {
      userId,
      flashcardId,
      known: input.known,
      reviewCount: 1,
      lastReviewedAt: now,
    },
    update: {
      known: input.known,
      reviewCount: { increment: 1 },
      lastReviewedAt: now,
    },
    select: {
      flashcardId: true,
      known: true,
      reviewCount: true,
      lastReviewedAt: true,
    },
  });

  const topicProgress = await syncTopicProgress(userId, flashcard.topicId);

  return {
    ...progress,
    topic: serializeTopicProgress(topicProgress),
  };
};
