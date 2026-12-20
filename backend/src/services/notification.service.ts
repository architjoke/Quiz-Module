import type { Prisma } from "@prisma/client";
import { logger } from "../config/logger.js";
import { ApiError } from "../lib/ApiError.js";
import { prisma } from "../lib/prisma.js";
import {
  buildPaginationMeta,
  getPagination,
  type Paginated,
} from "../utils/pagination.utils.js";
import type { ListNotificationsQuery } from "../validators/notification.validators.js";

const notificationSelect = {
  id: true,
  type: true,
  title: true,
  body: true,
  channel: true,
  status: true,
  createdAt: true,
  sentAt: true,
  readAt: true,
} satisfies Prisma.NotificationSelect;

export interface CreateNotificationInput {
  userId: string;
  type: string;
  title: string;
  body: string;
}

/**
 * Creates an in-app notification (immediately delivered to the inbox).
 * Never throws: a failed notification must not break the business flow that triggered it.
 */
export const createNotification = async (
  input: CreateNotificationInput
): Promise<{ id: string } | null> => {
  try {
    return await prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        channel: "IN_APP",
        status: "SENT",
        sentAt: new Date(),
      },
      select: { id: true },
    });
  } catch (error) {
    logger.error("Failed to create notification", {
      userId: input.userId,
      type: input.type,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
};

/** Only the owner's in-app notifications; newest first. */
export const listNotifications = async (
  userId: string,
  query: ListNotificationsQuery
): Promise<Paginated<unknown> & { unreadCount: number }> => {
  const pagination = getPagination(query);
  const base: Prisma.NotificationWhereInput = {
    userId,
    channel: "IN_APP",
    status: "SENT",
  };
  const where: Prisma.NotificationWhereInput = {
    ...base,
    ...(query.unread === true ? { readAt: null } : {}),
  };

  const [items, total, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
      select: notificationSelect,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { ...base, readAt: null } }),
  ]);

  return {
    items,
    meta: buildPaginationMeta(pagination, total),
    unreadCount,
  };
};

/** Idempotent; the `userId` filter makes it impossible to touch another user's notification. */
export const markAsRead = async (userId: string, notificationId: string) => {
  const existing = await prisma.notification.findFirst({
    where: { id: notificationId, userId },
    select: { id: true, readAt: true },
  });
  if (!existing) {
    throw ApiError.notFound("Notification not found", "NOTIFICATION_NOT_FOUND");
  }
  if (existing.readAt) {
    return prisma.notification.findFirstOrThrow({
      where: { id: existing.id, userId },
      select: notificationSelect,
    });
  }

  await prisma.notification.updateMany({
    where: { id: existing.id, userId, readAt: null },
    data: { readAt: new Date() },
  });
  return prisma.notification.findFirstOrThrow({
    where: { id: existing.id, userId },
    select: notificationSelect,
  });
};
