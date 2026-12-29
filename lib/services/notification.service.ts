import { db } from "@/lib/db";
import { assertActorAccess, type AuthenticatedActor } from "@/lib/rbac";
import { ServiceError } from "@/lib/validators/admin";
import {
  assertNotificationOwnership,
  type MarkNotificationsReadInput,
} from "@/lib/validators/notifications";

/**
 * Lists the authenticated user's own notifications and unread count (BR-30).
 */
export async function listNotificationsForActor(
  actor: AuthenticatedActor,
  unreadOnly = false
) {
  assertActorAccess(actor);

  const [notifications, unreadCount] = await Promise.all([
    db.notification.findMany({
      where: {
        userId: actor.id,
        ...(unreadOnly ? { readAt: null } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    db.notification.count({
      where: {
        userId: actor.id,
        readAt: null,
      },
    }),
  ]);

  return { notifications, unreadCount };
}

/**
 * Marks one or all of the caller's own notifications as read (BR-30).
 */
export async function markNotificationsReadForActor(
  actor: AuthenticatedActor,
  input: MarkNotificationsReadInput
) {
  assertActorAccess(actor);

  if (input.action === "MARK_ALL_READ") {
    const result = await db.notification.updateMany({
      where: { userId: actor.id, readAt: null },
      data: { readAt: new Date() },
    });
    return { updatedCount: result.count, unreadCount: 0 };
  }

  const notification = await db.notification.findUnique({
    where: { id: input.notificationId },
    select: { id: true, userId: true, readAt: true },
  });

  if (!notification) {
    throw new ServiceError(
      "Notification not found.",
      404,
      "NOTIFICATION_NOT_FOUND"
    );
  }

  assertNotificationOwnership(notification.userId, actor.id);

  if (!notification.readAt) {
    await db.notification.update({
      where: { id: notification.id },
      data: { readAt: new Date() },
    });
  }

  const unreadCount = await db.notification.count({
    where: { userId: actor.id, readAt: null },
  });

  return { updatedCount: notification.readAt ? 0 : 1, unreadCount };
}
