import { Prisma } from "@prisma/client";
import { ApiError } from "../lib/ApiError.js";
import { prisma } from "../lib/prisma.js";
import type { UpdateProfileInput } from "../validators/profile.validators.js";
import { publicUserSelect, toPublicUser } from "./user.service.js";

export const getProfile = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: publicUserSelect,
  });
  if (!user) throw ApiError.notFound("User not found", "USER_NOT_FOUND");
  return toPublicUser(user);
};

export const updateProfile = async (
  userId: string,
  input: UpdateProfileInput
) => {
  if (input.selectedCmaPartId) {
    const part = await prisma.cmaPart.findFirst({
      where: { id: input.selectedCmaPartId, isActive: true },
      select: { id: true },
    });
    if (!part) {
      throw ApiError.badRequest(
        "Selected CMA part does not exist",
        "INVALID_CMA_PART"
      );
    }
  }

  const data: Prisma.UserUpdateInput = {};
  if (input.fullName !== undefined) data.fullName = input.fullName;
  if (input.targetExamDate !== undefined)
    data.targetExamDate = input.targetExamDate;
  if (input.weeklyStudyHours !== undefined) {
    data.weeklyStudyHours = input.weeklyStudyHours;
  }
  if (input.selectedCmaPartId !== undefined) {
    data.selectedCmaPart = input.selectedCmaPartId
      ? { connect: { id: input.selectedCmaPartId } }
      : { disconnect: true };
  }
  if (input.notificationPreferences !== undefined) {
    data.notificationPreferences =
      input.notificationPreferences === null
        ? Prisma.DbNull
        : (input.notificationPreferences as Prisma.InputJsonObject);
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data,
    select: publicUserSelect,
  });
  return toPublicUser(user);
};
