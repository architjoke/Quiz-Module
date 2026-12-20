import { Router } from "express";
import * as adminUsersController from "../../controllers/admin/users.admin.controller.js";
import { validate } from "../../middlewares/validate.js";
import {
  adminListUsersQuerySchema,
  adminUserIdParamsSchema,
  assignUserRoleSchema,
  updateUserStatusSchema,
} from "../../validators/admin.users.validators.js";

const router = Router();

router.get(
  "/",
  validate({ query: adminListUsersQuerySchema }),
  adminUsersController.listUsers
);
router.get(
  "/:userId",
  validate({ params: adminUserIdParamsSchema }),
  adminUsersController.getUser
);
router.patch(
  "/:userId/status",
  validate({ params: adminUserIdParamsSchema, body: updateUserStatusSchema }),
  adminUsersController.updateUserStatus
);
// Authorization (PLATFORM_OWNER only) is enforced in the service layer.
router.patch(
  "/:userId/role",
  validate({ params: adminUserIdParamsSchema, body: assignUserRoleSchema }),
  adminUsersController.assignUserRole
);

export default router;
