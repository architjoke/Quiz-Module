import { asyncHandler } from "../lib/AsyncHandler.js";
import { sendSuccess } from "../lib/ApiResponse.js";
import * as profileService from "../services/profile.service.js";
import { requireUser, validated } from "../utils/request.utils.js";
import type { UpdateProfileInput } from "../validators/profile.validators.js";

export const getProfile = asyncHandler(async (req, res) => {
  const profile = await profileService.getProfile(requireUser(req).id);
  return sendSuccess(res, profile);
});

export const updateProfile = asyncHandler(async (req, res) => {
  const profile = await profileService.updateProfile(
    requireUser(req).id,
    validated.body<UpdateProfileInput>(req)
  );
  return sendSuccess(res, profile, { message: "Profile updated" });
});
