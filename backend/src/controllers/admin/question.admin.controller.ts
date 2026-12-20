import { HTTP_STATUS } from "../../config/constants.js";
import { sendSuccess } from "../../lib/ApiResponse.js";
import { asyncHandler } from "../../lib/AsyncHandler.js";
import * as questionService from "../../services/question.service.js";
import {
  parseParams,
  requireUser,
  validated,
} from "../../utils/request.utils.js";
import {
  adminQuestionIdParamsSchema,
  type AdminListQuestionsQuery,
  type CreateQuestionInput,
  type SetQuestionStatusInput,
  type UpdateQuestionInput,
} from "../../validators/admin.question.validators.js";
import { auditAdminAction } from "./audit.helper.js";

export const listQuestions = asyncHandler(async (req, res) => {
  const { items, meta } = await questionService.adminListQuestions(
    validated.query<AdminListQuestionsQuery>(req)
  );
  return sendSuccess(res, items, { meta });
});

export const getQuestion = asyncHandler(async (req, res) => {
  const { questionId } = parseParams(req, adminQuestionIdParamsSchema);
  return sendSuccess(res, await questionService.adminGetQuestion(questionId));
});

export const createQuestion = asyncHandler(async (req, res) => {
  const question = await questionService.createQuestion(
    requireUser(req).id,
    validated.body<CreateQuestionInput>(req)
  );
  await auditAdminAction(req, {
    action: "question.create",
    entityType: "Question",
    entityId: question.id,
    afterData: question,
  });
  return sendSuccess(res, question, { statusCode: HTTP_STATUS.CREATED });
});

export const updateQuestion = asyncHandler(async (req, res) => {
  const { questionId } = parseParams(req, adminQuestionIdParamsSchema);
  const { before, after } = await questionService.updateQuestion(
    requireUser(req).id,
    questionId,
    validated.body<UpdateQuestionInput>(req)
  );
  await auditAdminAction(req, {
    action:
      before.status !== after.status
        ? "question.status_change"
        : "question.update",
    entityType: "Question",
    entityId: questionId,
    beforeData: before,
    afterData: after,
  });
  return sendSuccess(res, after);
});

export const setQuestionStatus = asyncHandler(async (req, res) => {
  const { questionId } = parseParams(req, adminQuestionIdParamsSchema);
  const { before, after } = await questionService.setQuestionStatus(
    requireUser(req).id,
    questionId,
    validated.body<SetQuestionStatusInput>(req)
  );
  await auditAdminAction(req, {
    action: "question.status_change",
    entityType: "Question",
    entityId: questionId,
    beforeData: { status: before.status },
    afterData: { status: after.status },
  });
  return sendSuccess(res, after);
});
