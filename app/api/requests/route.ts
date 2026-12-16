import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import {
  createBloodRequest,
  listRequestsForActor,
} from "@/lib/services/request.service";
import { createRequestSchema } from "@/lib/validators/requests";

/**
 * GET /api/requests — Lists requests scoped to the caller's role and ownership (BR-22).
 */
export async function GET(request: Request) {
  try {
    const actor = await requireApiActor();
    const { searchParams } = new URL(request.url);
    const scopeParam = searchParams.get("scope");
    const scope =
      scopeParam === "incoming" || scopeParam === "outgoing"
        ? scopeParam
        : "all";

    const requests = await listRequestsForActor(actor, scope);
    return NextResponse.json({ requests });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * POST /api/requests — Raises a new emergency blood request to a verified facility (BR-05, BR-17, BR-24).
 */
export async function POST(request: Request) {
  try {
    const actor = await requireApiActor();
    const body = await request.json();
    const parsed = createRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const created = await createBloodRequest(actor, parsed.data);
    return NextResponse.json({ request: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
