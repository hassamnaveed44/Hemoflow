import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";
import { handleApiError, requireApiActor } from "@/lib/auth";

const updateMeSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
});

/**
 * GET /api/me — Returns the authenticated user's Hemoflow profile, role, and facility.
 */
export async function GET() {
  try {
    const actor = await requireApiActor();
    return NextResponse.json({
      user: {
        id: actor.id,
        name: actor.name,
        email: actor.email,
        role: actor.role,
        status: actor.status,
        emailVerified: actor.emailVerified,
        city: actor.city,
        address: actor.address,
        latitude: actor.latitude,
        longitude: actor.longitude,
        facility: actor.facility,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * PATCH /api/me — Updates the authenticated user's own display name.
 */
export async function PATCH(request: Request) {
  try {
    const actor = await requireApiActor();
    const body = await request.json();
    const parsed = updateMeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updated = await db.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: actor.id },
        data: { name: parsed.data.name },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          emailVerified: true,
        },
      });

      await recordAuditLog(
        {
          userId: actor.id,
          action: "USER_PROFILE_UPDATED",
          entity: "User",
          entityId: actor.id,
          details: { name: parsed.data.name },
        },
        tx
      );

      return user;
    });

    return NextResponse.json({ user: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
