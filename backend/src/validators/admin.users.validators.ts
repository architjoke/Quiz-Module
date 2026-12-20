import { z } from "zod";
import { ROLES, USER_STATUS } from "../config/constants.js";
import { paginationQuerySchema, uuidParams } from "./common.validators.js";

export const adminUserIdParamsSchema = uuidParams("userId");

const roleSchema = z.enum([ROLES.STUDENT, ROLES.ADMIN, ROLES.PLATFORM_OWNER]);

export const adminListUsersQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).max(200).optional(),
  status: z
    .enum([USER_STATUS.ACTIVE, USER_STATUS.SUSPENDED, USER_STATUS.DELETED])
    .optional(),
  role: roleSchema.optional(),
});

/** Only suspend/activate is exposed; deletion is not an admin CMS action. */
export const updateUserStatusSchema = z
  .object({
    status: z.enum([USER_STATUS.ACTIVE, USER_STATUS.SUSPENDED]),
  })
  .strict();

export const assignUserRoleSchema = z.object({ role: roleSchema }).strict();

export type AdminListUsersQuery = z.infer<typeof adminListUsersQuerySchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
export type AssignUserRoleInput = z.infer<typeof assignUserRoleSchema>;
