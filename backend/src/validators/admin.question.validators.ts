import { z } from "zod";
import {
  paginationQuerySchema,
  uuidParams,
  uuidSchema,
} from "./common.validators.js";
import { contentStatusSchema } from "./admin.content.validators.js";

export const adminQuestionIdParamsSchema = uuidParams("questionId");

const questionTypeSchema = z.enum([
  "MCQ",
  "NUMERIC",
  "CALCULATION",
  "CASE_BASED",
]);
const difficultySchema = z.enum(["EASY", "MEDIUM", "HARD"]);

const numericValue = z.number().finite().min(-1e11).max(1e11);

const optionInputSchema = z
  .object({
    /** Present when editing an existing option in place. */
    id: uuidSchema.optional(),
    optionText: z.string().trim().min(1).max(2_000),
    isCorrect: z.boolean(),
    displayOrder: z.number().int().min(0).max(1_000).optional(),
  })
  .strict();

const optionsSchema = z
  .array(optionInputSchema)
  .max(10)
  .superRefine((options, ctx) => {
    const orders = options.map((option, index) => option.displayOrder ?? index);
    if (new Set(orders).size !== orders.length) {
      ctx.addIssue({
        code: "custom",
        message: "Option displayOrder values must be unique",
      });
    }
    const ids = options.flatMap((option) => (option.id ? [option.id] : []));
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: "custom", message: "Duplicate option id" });
    }
  });

export const adminListQuestionsQuerySchema = paginationQuerySchema.extend({
  cmaPartId: uuidSchema.optional(),
  subjectId: uuidSchema.optional(),
  topicId: uuidSchema.optional(),
  subtopicId: uuidSchema.optional(),
  status: contentStatusSchema.optional(),
  difficulty: difficultySchema.optional(),
  questionType: questionTypeSchema.optional(),
  search: z.string().trim().min(1).max(200).optional(),
});

export const createQuestionSchema = z
  .object({
    topicId: uuidSchema,
    subtopicId: uuidSchema.nullable().optional(),
    questionType: questionTypeSchema,
    questionText: z.string().trim().min(1).max(20_000),
    explanation: z.string().trim().max(20_000).nullable().optional(),
    difficulty: difficultySchema,
    status: contentStatusSchema.optional(),
    options: optionsSchema.optional(),
    correctNumeric: numericValue.nullable().optional(),
    numericTolerance: z
      .number()
      .finite()
      .min(0)
      .max(1e11)
      .nullable()
      .optional(),
  })
  .strict();

export const updateQuestionSchema = z
  .object({
    topicId: uuidSchema.optional(),
    subtopicId: uuidSchema.nullable().optional(),
    questionType: questionTypeSchema.optional(),
    questionText: z.string().trim().min(1).max(20_000).optional(),
    explanation: z.string().trim().max(20_000).nullable().optional(),
    difficulty: difficultySchema.optional(),
    status: contentStatusSchema.optional(),
    /** Full replacement list; items with `id` update that option, others are created. */
    options: optionsSchema.optional(),
    correctNumeric: numericValue.nullable().optional(),
    numericTolerance: z
      .number()
      .finite()
      .min(0)
      .max(1e11)
      .nullable()
      .optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided",
  });

export const setQuestionStatusSchema = z
  .object({ status: contentStatusSchema })
  .strict();

export type AdminListQuestionsQuery = z.infer<
  typeof adminListQuestionsQuerySchema
>;
export type CreateQuestionInput = z.infer<typeof createQuestionSchema>;
export type UpdateQuestionInput = z.infer<typeof updateQuestionSchema>;
export type SetQuestionStatusInput = z.infer<typeof setQuestionStatusSchema>;
