import { z } from "zod";
import { AuthError } from "@/lib/rbac";

export const markNotificationsReadSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("MARK_ALL_READ"),
  }),
  z.object({
    action: z.literal("MARK_ONE_READ"),
    notificationId: z.string().trim().min(1, "Notification ID is required"),
  }),
]);

export type MarkNotificationsReadInput = z.infer<
  typeof markNotificationsReadSchema
>;

/**
 * Enforces BR-30: a user may only read or mutate their own notifications.
 */
export function assertNotificationOwnership(
  notificationUserId: string,
  actorId: string
): void {
  if (notificationUserId !== actorId) {
    throw new AuthError(
      "You do not have permission to access another user's notifications (BR-30).",
      403,
      "FORBIDDEN_OWNERSHIP"
    );
  }
}
