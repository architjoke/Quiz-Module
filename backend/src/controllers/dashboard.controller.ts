import { asyncHandler } from "../lib/AsyncHandler.js";
import { sendSuccess } from "../lib/ApiResponse.js";
import * as dashboardService from "../services/dashboard.service.js";
import { requireUser, validated } from "../utils/request.utils.js";
import type {
  MistakeIdParams,
  MistakesQuery,
  WeakAreasQuery,
} from "../validators/dashboard.validators.js";

export const getSummary = asyncHandler(async (req, res) => {
  return sendSuccess(
    res,
    await dashboardService.getSummary(requireUser(req).id)
  );
});

export const getWeakAreas = asyncHandler(async (req, res) => {
  const result = await dashboardService.getWeakAreas(
    requireUser(req).id,
    validated.query<WeakAreasQuery>(req)
  );
  return sendSuccess(res, result);
});

export const listMistakes = asyncHandler(async (req, res) => {
  const { items, meta } = await dashboardService.listMistakes(
    requireUser(req).id,
    validated.query<MistakesQuery>(req)
  );
  return sendSuccess(res, items, { meta });
});

export const resolveMistake = asyncHandler(async (req, res) => {
  const { mistakeId } = validated.params<MistakeIdParams>(req);
  return sendSuccess(
    res,
    await dashboardService.resolveMistake(requireUser(req).id, mistakeId)
  );
});

export const retryMistake = asyncHandler(async (req, res) => {
  const { mistakeId } = validated.params<MistakeIdParams>(req);
  return sendSuccess(
    res,
    await dashboardService.retryMistake(requireUser(req).id, mistakeId)
  );
});
