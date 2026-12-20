import { z } from "zod";
import { uuidSchema } from "./common.validators.js";

const dateOnlySchema = z.iso
  .date("Must be a date in YYYY-MM-DD format")
  .transform((value) => new Date(`${value}T00:00:00.000Z`));

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(200),
    targetExamDate: dateOnlySchema.nullable(),
    selectedCmaPartId: uuidSchema.nullable(),
    weeklyStudyHours: z.number().int().min(0).max(168).nullable(),
    notificationPreferences: z.record(z.string(), z.unknown()).nullable(),
  })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided",
  });

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
