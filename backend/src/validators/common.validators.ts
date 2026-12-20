import { z } from "zod";
import { PAGINATION } from "../config/constants.js";

export const uuidSchema = z.uuid("Must be a valid UUID");

/** Builds a `{ [name]: uuid }` params schema, e.g. `uuidParams("topicId")`. */
export const uuidParams = <K extends string>(...names: K[]) =>
  z.object(
    Object.fromEntries(names.map((name) => [name, uuidSchema])) as Record<
      K,
      typeof uuidSchema
    >
  );

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(PAGINATION.DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PAGINATION.MAX_LIMIT)
    .default(PAGINATION.DEFAULT_LIMIT),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

/** `?flag=true|false` -> boolean (undefined when omitted). */
export const booleanQuerySchema = z
  .enum(["true", "false"])
  .transform((value) => value === "true");

export const idParamsSchema = uuidParams("id");
export type IdParams = z.infer<typeof idParamsSchema>;
