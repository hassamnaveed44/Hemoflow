import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import {
  listNotificationsForActor,
  markNotificationsReadForActor,
} from "@/lib/services/notification.service";
import { markNotificationsReadSchema } from "@/lib/validators/notifications";

/**
 * GET /api/notifications — Lists authenticated user's own notifications and unread count (BR-30).
 */
export async function GET(request: Request) {
  try {
    const actor = await requireApiActor();
    const { searchParams } = new URL(request.url);
    const unreadOnly = searchParams.get("unread") === "true";

    const result = await listNotificationsForActor(actor, unreadOnly);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * PATCH /api/notifications — Marks one or all of the caller's own notifications as read (BR-30).
 */
export async function PATCH(request: Request) {
  try {
    const actor = await requireApiActor();
    const body = await request.json();
    const parsed = markNotificationsReadSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await markNotificationsReadForActor(actor, parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
