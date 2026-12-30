import { describe, expect, it } from "vitest";
import { AuthError } from "../lib/rbac";
import {
  assertNotificationOwnership,
  markNotificationsReadSchema,
} from "../lib/validators/notifications";

describe("In-App Notifications & Ownership Rules (BR-30)", () => {
  it("validates mark-read schemas", () => {
    expect(
      markNotificationsReadSchema.safeParse({ action: "MARK_ALL_READ" }).success
    ).toBe(true);
    expect(
      markNotificationsReadSchema.safeParse({
        action: "MARK_ONE_READ",
        notificationId: "notif_1",
      }).success
    ).toBe(true);
    expect(
      markNotificationsReadSchema.safeParse({
        action: "MARK_ONE_READ",
        notificationId: " ",
      }).success
    ).toBe(false);
  });

  it("enforces own-notifications-only ownership (BR-30)", () => {
    expect(() =>
      assertNotificationOwnership("user_1", "user_1")
    ).not.toThrow();

    try {
      assertNotificationOwnership("user_2", "user_1");
      expect.fail("Expected AuthError");
    } catch (err) {
      expect(err).toBeInstanceOf(AuthError);
      expect((err as AuthError).statusCode).toBe(403);
      expect((err as AuthError).code).toBe("FORBIDDEN_OWNERSHIP");
    }
  });
});
