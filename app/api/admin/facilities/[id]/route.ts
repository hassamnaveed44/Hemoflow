import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import { decideFacilityVerification } from "@/lib/services/admin.service";
import { facilityDecisionSchema } from "@/lib/validators/admin";

/**
 * PATCH /api/admin/facilities/[id] — Approves or rejects a pending facility (with required reason).
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireApiActor({ allowedRoles: ["PLATFORM_ADMIN"] });
    const { id } = await context.params;

    const body = await request.json();
    const parsed = facilityDecisionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const facility = await decideFacilityVerification(actor, id, parsed.data);
    return NextResponse.json({ facility });
  } catch (error) {
    return handleApiError(error);
  }
}
