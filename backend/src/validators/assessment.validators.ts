import { z } from "zod";
import {
  paginationQuerySchema,
  uuidParams,
  uuidSchema,
} from "./common.validators.js";

export { idParamsSchema as testIdParamsSchema } from "./common.validators.js";

export const attemptIdParamsSchema = uuidParams("attemptId");

export const listTestsQuerySchema = paginationQuerySchema.extend({
  cmaPartId: uuidSchema.optional(),
});

const answerItemSchema = z
  .object({
    questionId: uuidSchema,
    // `null` clears a previously saved answer.
    selectedOptionId: uuidSchema.nullable().optional(),
    numericAnswer: z
      .number()
      .finite()
      .min(-1e11)
      .max(1e11)
      .nullable()
      .optional(),
    timeSpentSeconds: z.number().int().min(0).max(86_400).optional(),
  })
  .strict()
  .refine((value) => !(value.selectedOptionId && value.numericAnswer != null), {
    message: "Provide only one of selectedOptionId or numericAnswer",
  });

export const saveAnswersSchema = z
  .object({
    answers: z.array(answerItemSchema).min(1).max(200),
  })
  .strict()
  .refine(
    (value) =>
      new Set(value.answers.map((answer) => answer.questionId)).size ===
      value.answers.length,
    { message: "Duplicate questionId in answers", path: ["answers"] }
  );

export type ListTestsQuery = z.infer<typeof listTestsQuerySchema>;
export type SaveAnswersInput = z.infer<typeof saveAnswersSchema>;
