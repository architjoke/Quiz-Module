import { Prisma } from "@prisma/client";

export interface AnswerKey {
  /** Correct option for option-based questions (MCQ). */
  correctOptionId: string | null;
  /** Correct value for NUMERIC / CALCULATION questions. */
  correctNumeric: string | null;
  numericTolerance: string | null;
}

export interface SubmittedAnswer {
  selectedOptionId?: string | null;
  numericAnswer?: Prisma.Decimal | number | string | null;
}

/**
 * Returns whether the answer is correct, or `null` when nothing was answered
 * (or the question has no gradable key).
 */
export const gradeAnswer = (
  key: AnswerKey,
  answer: SubmittedAnswer
): boolean | null => {
  if (key.correctOptionId) {
    if (!answer.selectedOptionId) return null;
    return answer.selectedOptionId === key.correctOptionId;
  }

  if (key.correctNumeric !== null) {
    if (answer.numericAnswer === null || answer.numericAnswer === undefined) {
      return null;
    }
    const given = new Prisma.Decimal(answer.numericAnswer);
    const expected = new Prisma.Decimal(key.correctNumeric);
    const tolerance = new Prisma.Decimal(key.numericTolerance ?? 0);
    return given.minus(expected).abs().lte(tolerance);
  }

  return null;
};
