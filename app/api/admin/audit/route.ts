import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import { listAuditLogsForAdmin } from "@/lib/services/admin.service";

/**
 * GET /api/admin/audit — Queries the append-only audit log with optional filters.
 */
export async function GET(request: Request) {
  try {
    await requireApiActor({ allowedRoles: ["PLATFORM_ADMIN"] });

    const { searchParams } = new URL(request.url);
    const entity = searchParams.get("entity")?.trim() || undefined;
    const action = searchParams.get("action")?.trim() || undefined;
    const limitRaw = searchParams.get("limit");
    const limit = limitRaw ? Number.parseInt(limitRaw, 10) : undefined;

    const logs = await listAuditLogsForAdmin({
      entity,
      action,
      limit: Number.isFinite(limit) ? limit : undefined,
    });

    return NextResponse.json({ logs });
  } catch (error) {
    return handleApiError(error);
  }
}
