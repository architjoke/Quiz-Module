import { asyncHandler } from "../lib/AsyncHandler.js";
import { sendSuccess } from "../lib/ApiResponse.js";
import * as notificationService from "../services/notification.service.js";
import type { IdParams } from "../validators/common.validators.js";
import type { ListNotificationsQuery } from "../validators/notification.validators.js";
import { requireUser, validated } from "../utils/request.utils.js";

export const listNotifications = asyncHandler(async (req, res) => {
  const { items, meta, unreadCount } =
    await notificationService.listNotifications(
      requireUser(req).id,
      validated.query<ListNotificationsQuery>(req)
    );
  return sendSuccess(res, items, { meta: { ...meta, unreadCount } });
});

export const markAsRead = asyncHandler(async (req, res) => {
  const { id } = validated.params<IdParams>(req);
  return sendSuccess(
    res,
    await notificationService.markAsRead(requireUser(req).id, id)
  );
});
