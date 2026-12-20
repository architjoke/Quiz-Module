import { z } from "zod";
import {
  booleanQuerySchema,
  paginationQuerySchema,
} from "./common.validators.js";

export { idParamsSchema as notificationIdParamsSchema } from "./common.validators.js";

export const listNotificationsQuerySchema = paginationQuerySchema.extend({
  /** `?unread=true` returns only unread notifications. */
  unread: booleanQuerySchema.optional(),
});

export type ListNotificationsQuery = z.infer<
  typeof listNotificationsQuerySchema
>;
