import { HTTP_STATUS } from "../../config/constants.js";
import { sendSuccess } from "../../lib/ApiResponse.js";
import { asyncHandler } from "../../lib/AsyncHandler.js";
import * as assessmentService from "../../services/assessment.service.js";
import { parseParams, validated } from "../../utils/request.utils.js";
import {
  adminTestIdParamsSchema,
  adminTestQuestionParamsSchema,
  type AdminListTestsQuery,
  type AttachTestQuestionsInput,
  type CreateTestInput,
  type UpdateTestInput,
  type UpdateTestQuestionInput,
} from "../../validators/admin.assessment.validators.js";
import { auditAdminAction } from "./audit.helper.js";

export const listTests = asyncHandler(async (req, res) => {
  const { items, meta } = await assessmentService.adminListTests(
    validated.query<AdminListTestsQuery>(req)
  );
  return sendSuccess(res, items, { meta });
});

export const getTest = asyncHandler(async (req, res) => {
  const { testId } = parseParams(req, adminTestIdParamsSchema);
  return sendSuccess(res, await assessmentService.adminGetTest(testId));
});

export const createTest = asyncHandler(async (req, res) => {
  const test = await assessmentService.createTest(
    validated.body<CreateTestInput>(req)
  );
  await auditAdminAction(req, {
    action: "test.create",
    entityType: "Test",
    entityId: test.id,
    afterData: test,
  });
  return sendSuccess(res, test, { statusCode: HTTP_STATUS.CREATED });
});

export const updateTest = asyncHandler(async (req, res) => {
  const { testId } = parseParams(req, adminTestIdParamsSchema);
  const { before, after } = await assessmentService.updateTest(
    testId,
    validated.body<UpdateTestInput>(req)
  );
  await auditAdminAction(req, {
    action:
      before.status !== after.status ? "test.status_change" : "test.update",
    entityType: "Test",
    entityId: testId,
    beforeData: before,
    afterData: after,
  });
  return sendSuccess(res, after);
});

export const attachQuestions = asyncHandler(async (req, res) => {
  const { testId } = parseParams(req, adminTestIdParamsSchema);
  const input = validated.body<AttachTestQuestionsInput>(req);
  const test = await assessmentService.attachTestQuestions(testId, input);
  await auditAdminAction(req, {
    action: "test.questions.attach",
    entityType: "Test",
    entityId: testId,
    afterData: { attached: input.questions, totalMarks: test.totalMarks },
  });
  return sendSuccess(res, test, { statusCode: HTTP_STATUS.CREATED });
});

export const updateTestQuestion = asyncHandler(async (req, res) => {
  const { testId, questionId } = parseParams(
    req,
    adminTestQuestionParamsSchema
  );
  const input = validated.body<UpdateTestQuestionInput>(req);
  const test = await assessmentService.updateTestQuestion(
    testId,
    questionId,
    input
  );
  await auditAdminAction(req, {
    action: "test.questions.update",
    entityType: "Test",
    entityId: testId,
    afterData: { questionId, ...input, totalMarks: test.totalMarks },
  });
  return sendSuccess(res, test);
});

export const detachQuestion = asyncHandler(async (req, res) => {
  const { testId, questionId } = parseParams(
    req,
    adminTestQuestionParamsSchema
  );
  const test = await assessmentService.detachTestQuestion(testId, questionId);
  await auditAdminAction(req, {
    action: "test.questions.detach",
    entityType: "Test",
    entityId: testId,
    beforeData: { questionId },
    afterData: { totalMarks: test.totalMarks },
  });
  return sendSuccess(res, test);
});
