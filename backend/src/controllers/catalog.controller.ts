import { asyncHandler } from "../lib/AsyncHandler.js";
import { sendSuccess } from "../lib/ApiResponse.js";
import * as catalogService from "../services/catalog.service.js";
import { validated } from "../utils/request.utils.js";

export const listParts = asyncHandler(async (_req, res) => {
  return sendSuccess(res, await catalogService.listParts());
});

export const listSubjects = asyncHandler(async (req, res) => {
  const { partId } = validated.params<{ partId: string }>(req);
  return sendSuccess(res, await catalogService.listSubjects(partId));
});

export const listTopics = asyncHandler(async (req, res) => {
  const { subjectId } = validated.params<{ subjectId: string }>(req);
  return sendSuccess(res, await catalogService.listTopics(subjectId));
});

export const listSubtopics = asyncHandler(async (req, res) => {
  const { topicId } = validated.params<{ topicId: string }>(req);
  return sendSuccess(res, await catalogService.listSubtopics(topicId));
});
