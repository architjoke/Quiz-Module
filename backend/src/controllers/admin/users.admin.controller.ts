import { sendSuccess } from "../../lib/ApiResponse.js";
import { asyncHandler } from "../../lib/AsyncHandler.js";
import * as adminUserService from "../../services/admin-user.service.js";
import {
  parseParams,
  requireUser,
  validated,
} from "../../utils/request.utils.js";
import {
  adminUserIdParamsSchema,
  type AdminListUsersQuery,
  type AssignUserRoleInput,
  type UpdateUserStatusInput,
} from "../../validators/admin.users.validators.js";
import { auditAdminAction } from "./audit.helper.js";

const summarize = (user: adminUserService.AdminUserView) => ({
  status: user.status,
  roles: user.roles,
});

export const listUsers = asyncHandler(async (req, res) => {
  const { items, meta } = await adminUserService.listUsers(
    validated.query<AdminListUsersQuery>(req)
  );
  return sendSuccess(res, items, { meta });
});

export const getUser = asyncHandler(async (req, res) => {
  const { userId } = parseParams(req, adminUserIdParamsSchema);
  return sendSuccess(res, await adminUserService.getUser(userId));
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const actor = requireUser(req);
  const { userId } = parseParams(req, adminUserIdParamsSchema);
  const { before, after } = await adminUserService.updateUserStatus(
    actor,
    userId,
    validated.body<UpdateUserStatusInput>(req)
  );
  if (before.status !== after.status) {
    await auditAdminAction(req, {
      action: after.status === "SUSPENDED" ? "user.suspend" : "user.activate",
      entityType: "User",
      entityId: userId,
      beforeData: summarize(before),
      afterData: summarize(after),
    });
  }
  return sendSuccess(res, after);
});

export const assignUserRole = asyncHandler(async (req, res) => {
  const actor = requireUser(req);
  const { userId } = parseParams(req, adminUserIdParamsSchema);
  const { before, after } = await adminUserService.assignUserRole(
    actor,
    userId,
    validated.body<AssignUserRoleInput>(req)
  );
  await auditAdminAction(req, {
    action: "user.role_assign",
    entityType: "User",
    entityId: userId,
    beforeData: summarize(before),
    afterData: summarize(after),
  });
  return sendSuccess(res, after);
});
