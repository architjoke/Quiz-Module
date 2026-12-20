import { z } from "zod";
import { paginationQuerySchema, uuidSchema } from "./common.validators.js";

export { idParamsSchema as questionIdParamsSchema } from "./common.validators.js";

export const listQuestionsQuerySchema = paginationQuerySchema.extend({
  cmaPartId: uuidSchema.optional(),
  subjectId: uuidSchema.optional(),
  topicId: uuidSchema.optional(),
  subtopicId: uuidSchema.optional(),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).optional(),
  questionType: z
    .enum(["MCQ", "NUMERIC", "CALCULATION", "CASE_BASED"])
    .optional(),
  search: z.string().trim().min(1).max(200).optional(),
});

/** MCQ-style questions send `selectedOptionId`; numeric ones send `numericAnswer`. */
export const attemptQuestionSchema = z
  .object({
    selectedOptionId: uuidSchema.optional(),
    numericAnswer: z.number().finite().min(-1e11).max(1e11).optional(),
    timeSpentSeconds: z.number().int().min(0).max(86_400).optional(),
  })
  .strict()
  .refine(
    (value) =>
      (value.selectedOptionId !== undefined) !==
      (value.numericAnswer !== undefined),
    { message: "Provide exactly one of selectedOptionId or numericAnswer" }
  );

export type ListQuestionsQuery = z.infer<typeof listQuestionsQuerySchema>;
export type AttemptQuestionInput = z.infer<typeof attemptQuestionSchema>;
