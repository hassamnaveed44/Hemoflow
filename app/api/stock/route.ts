import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import { FACILITY_ADMIN_ROLES } from "@/lib/rbac";
import { getFacilityStockSummary } from "@/lib/services/inventory.service";

/**
 * GET /api/stock — Returns live stock aggregates by blood group and component for the caller's facility.
 */
export async function GET() {
  try {
    const actor = await requireApiActor({
      allowedRoles: FACILITY_ADMIN_ROLES,
      requireVerifiedFacility: true,
    });

    const summary = await getFacilityStockSummary(actor);
    return NextResponse.json({ stock: summary });
  } catch (error) {
    return handleApiError(error);
  }
}
