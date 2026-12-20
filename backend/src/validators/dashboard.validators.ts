import { z } from "zod";
import {
  booleanQuerySchema,
  paginationQuerySchema,
  uuidParams,
  uuidSchema,
} from "./common.validators.js";

export const mistakeIdParamsSchema = uuidParams("mistakeId");
export type MistakeIdParams = z.infer<typeof mistakeIdParamsSchema>;

export const weakAreasQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(10),
  /** Topics with fewer answered questions than this are ignored (too noisy). */
  minAttempts: z.coerce.number().int().min(1).max(1000).default(1),
  /** Topics with accuracy (%) below this are considered weak. */
  threshold: z.coerce.number().min(1).max(100).default(70),
});

export const mistakesQuerySchema = paginationQuerySchema.extend({
  resolved: booleanQuerySchema.optional(),
  topicId: uuidSchema.optional(),
});

export type WeakAreasQuery = z.infer<typeof weakAreasQuerySchema>;
export type MistakesQuery = z.infer<typeof mistakesQuerySchema>;
