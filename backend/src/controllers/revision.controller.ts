import { asyncHandler } from "../lib/AsyncHandler.js";
import { sendSuccess } from "../lib/ApiResponse.js";
import { HTTP_STATUS } from "../config/constants.js";
import * as revisionService from "../services/revision.service.js";
import { requireUser, validated } from "../utils/request.utils.js";
import type {
  RevisionTaskParams,
  UpdateRevisionTaskInput,
} from "../validators/revision.validators.js";

export const getPlan = asyncHandler(async (req, res) => {
  return sendSuccess(
    res,
    await revisionService.getActivePlan(requireUser(req).id)
  );
});

export const generatePlan = asyncHandler(async (req, res) => {
  const plan = await revisionService.generatePlan(requireUser(req).id);
  return sendSuccess(res, plan, { statusCode: HTTP_STATUS.CREATED });
});

export const updateTask = asyncHandler(async (req, res) => {
  const { taskId } = validated.params<RevisionTaskParams>(req);
  const result = await revisionService.updateTask(
    requireUser(req).id,
    taskId,
    validated.body<UpdateRevisionTaskInput>(req)
  );
  return sendSuccess(res, result);
});
