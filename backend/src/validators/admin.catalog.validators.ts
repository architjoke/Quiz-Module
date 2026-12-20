import { z } from "zod";
import { uuidParams } from "./common.validators.js";

export const partIdParamsSchema = uuidParams("partId");
export const subjectIdParamsSchema = uuidParams("subjectId");
export const topicIdParamsSchema = uuidParams("topicId");
export const subtopicIdParamsSchema = uuidParams("subtopicId");

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(120)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug may only contain lowercase letters, numbers and single hyphens"
  );

const titleSchema = z.string().trim().min(1).max(200);
const sortOrderSchema = z.number().int().min(0).max(1_000_000);

const atLeastOneField = (value: object) => Object.keys(value).length > 0;
const atLeastOneFieldMessage = {
  message: "At least one field must be provided",
};

// ─── CMA parts ───────────────────────────────────────────────────────────────

export const createPartSchema = z
  .object({
    title: titleSchema,
    slug: slugSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updatePartSchema = z
  .object({
    title: titleSchema.optional(),
    slug: slugSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(atLeastOneField, atLeastOneFieldMessage);

// ─── Subjects / topics / subtopics (same shape) ──────────────────────────────

const createNodeShape = {
  title: titleSchema,
  slug: slugSchema.optional(),
  sortOrder: sortOrderSchema.optional(),
};

const updateNodeShape = {
  title: titleSchema.optional(),
  slug: slugSchema.optional(),
  sortOrder: sortOrderSchema.optional(),
};

export const createSubjectSchema = z.object(createNodeShape).strict();
export const updateSubjectSchema = z
  .object(updateNodeShape)
  .strict()
  .refine(atLeastOneField, atLeastOneFieldMessage);

export const createTopicSchema = z.object(createNodeShape).strict();
export const updateTopicSchema = z
  .object(updateNodeShape)
  .strict()
  .refine(atLeastOneField, atLeastOneFieldMessage);

export const createSubtopicSchema = z.object(createNodeShape).strict();
export const updateSubtopicSchema = z
  .object(updateNodeShape)
  .strict()
  .refine(atLeastOneField, atLeastOneFieldMessage);

export type CreatePartInput = z.infer<typeof createPartSchema>;
export type UpdatePartInput = z.infer<typeof updatePartSchema>;
export type CreateNodeInput = z.infer<typeof createSubjectSchema>;
export type UpdateNodeInput = z.infer<typeof updateSubjectSchema>;
