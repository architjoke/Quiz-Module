import { z } from "zod";
import { uuidParams } from "./common.validators.js";

export const topicProgressParamsSchema = uuidParams("topicId");
export const flashcardProgressParamsSchema = uuidParams("flashcardId");

export const updateTopicProgressSchema = z
  .object({
    notesCompleted: z.boolean().optional(),
  })
  .strict();

export const updateFlashcardProgressSchema = z
  .object({
    known: z.boolean(),
  })
  .strict();

export type TopicProgressParams = z.infer<typeof topicProgressParamsSchema>;
export type FlashcardProgressParams = z.infer<
  typeof flashcardProgressParamsSchema
>;
export type UpdateTopicProgressInput = z.infer<
  typeof updateTopicProgressSchema
>;
export type UpdateFlashcardProgressInput = z.infer<
  typeof updateFlashcardProgressSchema
>;
