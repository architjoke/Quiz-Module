import { HTTP_STATUS } from "../config/constants.js";
import { asyncHandler } from "../lib/AsyncHandler.js";
import { sendSuccess } from "../lib/ApiResponse.js";
import * as assessmentService from "../services/assessment.service.js";
import { requireUser, validated } from "../utils/request.utils.js";
import type {
  ListTestsQuery,
  SaveAnswersInput,
} from "../validators/assessment.validators.js";

export const listTests = asyncHandler(async (req, res) => {
  const { items, meta } = await assessmentService.listTests(
    requireUser(req).id,
    validated.query<ListTestsQuery>(req)
  );
  return sendSuccess(res, items, { meta });
});

export const getTest = asyncHandler(async (req, res) => {
  const { id } = validated.params<{ id: string }>(req);
  return sendSuccess(
    res,
    await assessmentService.getTest(requireUser(req).id, id)
  );
});

export const startTest = asyncHandler(async (req, res) => {
  const { id } = validated.params<{ id: string }>(req);
  const result = await assessmentService.startTest(requireUser(req).id, id);
  return sendSuccess(res, result, {
    statusCode: result.resumed ? HTTP_STATUS.OK : HTTP_STATUS.CREATED,
    message: result.resumed ? "Resumed in-progress attempt" : "Test started",
  });
});

export const saveAnswers = asyncHandler(async (req, res) => {
  const { attemptId } = validated.params<{ attemptId: string }>(req);
  const result = await assessmentService.saveAnswers(
    requireUser(req).id,
    attemptId,
    validated.body<SaveAnswersInput>(req)
  );
  return sendSuccess(res, result, { message: "Answers saved" });
});

export const submitAttempt = asyncHandler(async (req, res) => {
  const { attemptId } = validated.params<{ attemptId: string }>(req);
  const result = await assessmentService.submitAttempt(
    requireUser(req).id,
    attemptId
  );
  return sendSuccess(res, result, { message: "Test submitted" });
});

export const getAttemptResult = asyncHandler(async (req, res) => {
  const { attemptId } = validated.params<{ attemptId: string }>(req);
  const result = await assessmentService.getAttemptResult(
    requireUser(req).id,
    attemptId
  );
  return sendSuccess(res, result);
});
