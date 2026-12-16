import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import { getRequestDetailsForActor } from "@/lib/services/request.service";

/**
 * GET /api/requests/[id] — Fetches request details enforcing ownership & BR-28 privacy.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireApiActor();
    const { id } = await context.params;
    const requestDetails = await getRequestDetailsForActor(actor, id);
    return NextResponse.json({ request: requestDetails });
  } catch (error) {
    return handleApiError(error);
  }
}
