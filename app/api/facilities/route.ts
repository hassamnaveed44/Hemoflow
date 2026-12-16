import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import { listVerifiedTargetFacilities } from "@/lib/services/request.service";

/**
 * GET /api/facilities — Lists verified facilities available as request targets (BR-03, BR-24).
 */
export async function GET() {
  try {
    const actor = await requireApiActor();
    const facilities = await listVerifiedTargetFacilities(actor);
    return NextResponse.json({ facilities });
  } catch (error) {
    return handleApiError(error);
  }
}
