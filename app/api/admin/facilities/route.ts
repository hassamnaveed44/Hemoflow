import { VerificationStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import { listFacilitiesForAdmin } from "@/lib/services/admin.service";

const VALID_STATUSES = new Set<string>(["PENDING", "VERIFIED", "REJECTED"]);

/**
 * GET /api/admin/facilities — Lists facilities for Platform Admin verification queue.
 */
export async function GET(request: Request) {
  try {
    await requireApiActor({ allowedRoles: ["PLATFORM_ADMIN"] });

    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status")?.toUpperCase();
    const status =
      statusParam && VALID_STATUSES.has(statusParam)
        ? (statusParam as VerificationStatus)
        : undefined;

    const facilities = await listFacilitiesForAdmin(status);
    return NextResponse.json({ facilities });
  } catch (error) {
    return handleApiError(error);
  }
}
