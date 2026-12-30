import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import { FACILITY_ADMIN_ROLES } from "@/lib/rbac";
import { updateFacilityUnitStatus } from "@/lib/services/inventory.service";
import { updateUnitStatusSchema } from "@/lib/validators/inventory";

/**
 * PATCH /api/units/[id] — Transitions a blood unit's lifecycle state with ownership & audit checks.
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
    const parsed = updateUnitStatusSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const unit = await updateFacilityUnitStatus(actor, id, parsed.data);
    return NextResponse.json({ unit });
  } catch (error) {
    return handleApiError(error);
  }
}
