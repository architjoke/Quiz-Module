import { asyncHandler } from "../lib/AsyncHandler.js";
import { sendSuccess } from "../lib/ApiResponse.js";
import * as questionService from "../services/question.service.js";
import { requireUser, validated } from "../utils/request.utils.js";
import type {
  AttemptQuestionInput,
  ListQuestionsQuery,
} from "../validators/question.validators.js";

export const listQuestions = asyncHandler(async (req, res) => {
  const { items, meta } = await questionService.listQuestions(
    validated.query<ListQuestionsQuery>(req)
  );
  return sendSuccess(res, items, { meta });
});

export const getQuestion = asyncHandler(async (req, res) => {
  const { id } = validated.params<{ id: string }>(req);
  return sendSuccess(res, await questionService.getQuestion(id));
});

export const attemptQuestion = asyncHandler(async (req, res) => {
  const { id } = validated.params<{ id: string }>(req);
  const result = await questionService.attemptQuestion(
    requireUser(req).id,
    id,
    validated.body<AttemptQuestionInput>(req)
  );
  return sendSuccess(res, result, { statusCode: 201 });
});
