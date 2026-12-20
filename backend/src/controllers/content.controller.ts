import { asyncHandler } from "../lib/AsyncHandler.js";
import { sendSuccess } from "../lib/ApiResponse.js";
import * as contentService from "../services/content.service.js";
import { validated } from "../utils/request.utils.js";
import type { ContentListQuery } from "../validators/content.validators.js";

export const listNotes = asyncHandler(async (req, res) => {
  const { topicId } = validated.params<{ topicId: string }>(req);
  const { items, meta } = await contentService.listNotes(
    topicId,
    validated.query<ContentListQuery>(req)
  );
  return sendSuccess(res, items, { meta });
});

export const listFormulas = asyncHandler(async (req, res) => {
  const { topicId } = validated.params<{ topicId: string }>(req);
  const { items, meta } = await contentService.listFormulas(
    topicId,
    validated.query<ContentListQuery>(req)
  );
  return sendSuccess(res, items, { meta });
});

export const listFlashcards = asyncHandler(async (req, res) => {
  const { topicId } = validated.params<{ topicId: string }>(req);
  const { items, meta } = await contentService.listFlashcards(
    topicId,
    validated.query<ContentListQuery>(req)
  );
  return sendSuccess(res, items, { meta });
});
