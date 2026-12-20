import { Router } from "express";
import * as notificationController from "../controllers/notification.controller.js";
import { authenticate } from "../middlewares/authenticate.js";
import { validate } from "../middlewares/validate.js";
import { idParamsSchema } from "../validators/common.validators.js";
import { listNotificationsQuerySchema } from "../validators/notification.validators.js";

const router = Router();

router.use(authenticate);

router.get(
  "/",
  validate({ query: listNotificationsQuerySchema }),
  notificationController.listNotifications
);
router.patch(
  "/:id/read",
  validate({ params: idParamsSchema }),
  notificationController.markAsRead
);

export default router;
