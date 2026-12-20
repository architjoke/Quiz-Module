import { asyncHandler } from "../lib/AsyncHandler.js";
import { sendSuccess } from "../lib/ApiResponse.js";
import * as progressService from "../services/progress.service.js";
import { requireUser, validated } from "../utils/request.utils.js";
import type {
  FlashcardProgressParams,
  TopicProgressParams,
  UpdateFlashcardProgressInput,
  UpdateTopicProgressInput,
} from "../validators/progress.validators.js";

export const updateTopicProgress = asyncHandler(async (req, res) => {
  const { topicId } = validated.params<TopicProgressParams>(req);
  const result = await progressService.updateTopicProgress(
    requireUser(req).id,
    topicId,
    validated.body<UpdateTopicProgressInput>(req)
  );
  return sendSuccess(res, result);
});

export const updateFlashcardProgress = asyncHandler(async (req, res) => {
  const { flashcardId } = validated.params<FlashcardProgressParams>(req);
  const result = await progressService.updateFlashcardProgress(
    requireUser(req).id,
    flashcardId,
    validated.body<UpdateFlashcardProgressInput>(req)
  );
  return sendSuccess(res, result);
});
