import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import { FACILITY_ADMIN_ROLES } from "@/lib/rbac";
import { rejectBloodRequest } from "@/lib/services/request.service";
import { rejectRequestSchema } from "@/lib/validators/requests";

/**
 * PATCH /api/requests/[id]/reject — Rejects a pending request with a required reason (BR-21).
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireApiActor({
      allowedRoles: FACILITY_ADMIN_ROLES,
      requireVerifiedFacility: true,
    });
    const { id } = await context.params;

    const body = await request.json();
    const parsed = rejectRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updated = await rejectBloodRequest(actor, id, parsed.data.reason);
    return NextResponse.json({ request: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
