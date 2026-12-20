import { z } from "zod";
import { paginationQuerySchema, uuidParams } from "./common.validators.js";

export { topicIdParamsSchema } from "./admin.catalog.validators.js";

export const noteIdParamsSchema = uuidParams("noteId");
export const formulaIdParamsSchema = uuidParams("formulaId");
export const flashcardIdParamsSchema = uuidParams("flashcardId");

export const contentStatusSchema = z.enum([
  "DRAFT",
  "IN_REVIEW",
  "PUBLISHED",
  "ARCHIVED",
]);
export type ContentStatusValue = z.infer<typeof contentStatusSchema>;

const atLeastOneField = (value: object) => Object.keys(value).length > 0;
const atLeastOneFieldMessage = {
  message: "At least one field must be provided",
};

export const adminContentListQuerySchema = paginationQuerySchema.extend({
  status: contentStatusSchema.optional(),
});

// ─── Notes ───────────────────────────────────────────────────────────────────

/** Rich note body (e.g. a block/document JSON tree). Must be a non-null JSON value. */
const noteContentSchema = z
  .json()
  .refine((value) => value !== null, { message: "content must not be null" });

export const createNoteSchema = z
  .object({
    title: z.string().trim().min(1).max(300),
    content: noteContentSchema,
    status: contentStatusSchema.optional(),
  })
  .strict();

export const updateNoteSchema = z
  .object({
    title: z.string().trim().min(1).max(300).optional(),
    content: noteContentSchema.optional(),
    status: contentStatusSchema.optional(),
  })
  .strict()
  .refine(atLeastOneField, atLeastOneFieldMessage);

// ─── Formulas ────────────────────────────────────────────────────────────────

export const createFormulaSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    expression: z.string().trim().min(1).max(5_000),
    explanation: z.string().trim().max(10_000).nullable().optional(),
    status: contentStatusSchema.optional(),
  })
  .strict();

export const updateFormulaSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    expression: z.string().trim().min(1).max(5_000).optional(),
    explanation: z.string().trim().max(10_000).nullable().optional(),
    status: contentStatusSchema.optional(),
  })
  .strict()
  .refine(atLeastOneField, atLeastOneFieldMessage);

// ─── Flashcards ──────────────────────────────────────────────────────────────

export const createFlashcardSchema = z
  .object({
    front: z.string().trim().min(1).max(5_000),
    back: z.string().trim().min(1).max(5_000),
    status: contentStatusSchema.optional(),
  })
  .strict();

export const updateFlashcardSchema = z
  .object({
    front: z.string().trim().min(1).max(5_000).optional(),
    back: z.string().trim().min(1).max(5_000).optional(),
    status: contentStatusSchema.optional(),
  })
  .strict()
  .refine(atLeastOneField, atLeastOneFieldMessage);

export type AdminContentListQuery = z.infer<typeof adminContentListQuerySchema>;
export type CreateNoteInput = z.infer<typeof createNoteSchema>;
export type UpdateNoteInput = z.infer<typeof updateNoteSchema>;
export type CreateFormulaInput = z.infer<typeof createFormulaSchema>;
export type UpdateFormulaInput = z.infer<typeof updateFormulaSchema>;
export type CreateFlashcardInput = z.infer<typeof createFlashcardSchema>;
export type UpdateFlashcardInput = z.infer<typeof updateFlashcardSchema>;
