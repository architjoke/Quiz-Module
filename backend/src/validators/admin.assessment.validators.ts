import { z } from "zod";
import {
  paginationQuerySchema,
  uuidParams,
  uuidSchema,
} from "./common.validators.js";
import { contentStatusSchema } from "./admin.content.validators.js";

export const adminTestIdParamsSchema = uuidParams("testId");
export const adminTestQuestionParamsSchema = uuidParams("testId", "questionId");

const dateTimeSchema = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));

const marksSchema = z.number().finite().positive().max(1_000);

const availabilityWindowValid = (value: {
  availableFrom?: Date | null;
  availableTo?: Date | null;
}) =>
  !value.availableFrom ||
  !value.availableTo ||
  value.availableFrom.getTime() < value.availableTo.getTime();
const availabilityMessage = {
  message: "availableFrom must be before availableTo",
  path: ["availableTo"],
};

export const adminListTestsQuerySchema = paginationQuerySchema.extend({
  cmaPartId: uuidSchema.optional(),
  status: contentStatusSchema.optional(),
  search: z.string().trim().min(1).max(200).optional(),
});

/** `totalMarks` is derived from attached questions, never supplied. New tests start as DRAFT. */
export const createTestSchema = z
  .object({
    cmaPartId: uuidSchema,
    title: z.string().trim().min(1).max(300),
    description: z.string().trim().max(10_000).nullable().optional(),
    durationMinutes: z.number().int().min(1).max(1_440),
    passingScore: z.number().finite().min(0).max(100_000),
    availableFrom: dateTimeSchema.nullable().optional(),
    availableTo: dateTimeSchema.nullable().optional(),
  })
  .strict()
  .refine(availabilityWindowValid, availabilityMessage);

export const updateTestSchema = z
  .object({
    title: z.string().trim().min(1).max(300).optional(),
    description: z.string().trim().max(10_000).nullable().optional(),
    durationMinutes: z.number().int().min(1).max(1_440).optional(),
    passingScore: z.number().finite().min(0).max(100_000).optional(),
    availableFrom: dateTimeSchema.nullable().optional(),
    availableTo: dateTimeSchema.nullable().optional(),
    status: contentStatusSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided",
  })
  .refine(availabilityWindowValid, availabilityMessage);

export const attachTestQuestionsSchema = z
  .object({
    questions: z
      .array(
        z
          .object({
            questionId: uuidSchema,
            marks: marksSchema,
            displayOrder: z.number().int().min(1).max(10_000).optional(),
          })
          .strict()
      )
      .min(1)
      .max(200),
  })
  .strict()
  .superRefine((value, ctx) => {
    const ids = value.questions.map((q) => q.questionId);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: "custom", message: "Duplicate questionId" });
    }
    const orders = value.questions.flatMap((q) =>
      q.displayOrder !== undefined ? [q.displayOrder] : []
    );
    if (new Set(orders).size !== orders.length) {
      ctx.addIssue({ code: "custom", message: "Duplicate displayOrder" });
    }
  });

export const updateTestQuestionSchema = z
  .object({
    marks: marksSchema.optional(),
    displayOrder: z.number().int().min(1).max(10_000).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided",
  });

export type AdminListTestsQuery = z.infer<typeof adminListTestsQuerySchema>;
export type CreateTestInput = z.infer<typeof createTestSchema>;
export type UpdateTestInput = z.infer<typeof updateTestSchema>;
export type AttachTestQuestionsInput = z.infer<
  typeof attachTestQuestionsSchema
>;
export type UpdateTestQuestionInput = z.infer<typeof updateTestQuestionSchema>;
