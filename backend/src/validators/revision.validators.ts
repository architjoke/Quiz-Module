import { z } from "zod";
import { uuidParams } from "./common.validators.js";

export const revisionTaskParamsSchema = uuidParams("taskId");

export const updateRevisionTaskSchema = z
  .object({
    status: z.enum(["COMPLETED", "SKIPPED"]),
  })
  .strict();

export type RevisionTaskParams = z.infer<typeof revisionTaskParamsSchema>;
export type UpdateRevisionTaskInput = z.infer<typeof updateRevisionTaskSchema>;
