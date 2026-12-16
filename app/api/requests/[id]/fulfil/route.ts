import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import { FACILITY_ADMIN_ROLES } from "@/lib/rbac";
import { fulfilBloodRequest } from "@/lib/services/request.service";

/**
 * PATCH /api/requests/[id]/fulfil — Atomically issues the exact units reserved for this request (BR-14, BR-23).
 */
export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireApiActor({
      allowedRoles: FACILITY_ADMIN_ROLES,
      requireVerifiedFacility: true,
    });
    const { id } = await context.params;

    const result = await fulfilBloodRequest(actor, id);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
