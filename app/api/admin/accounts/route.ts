import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import {
  listAccountsForAdmin,
  updateAccountStatus,
} from "@/lib/services/admin.service";
import { accountStatusUpdateSchema } from "@/lib/validators/admin";

/**
 * GET /api/admin/accounts — Lists all platform user accounts.
 */
export async function GET() {
  try {
    await requireApiActor({ allowedRoles: ["PLATFORM_ADMIN"] });
    const accounts = await listAccountsForAdmin();
    return NextResponse.json({ accounts });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * PATCH /api/admin/accounts — Suspends or reactivates a user account (BR-06).
 */
export async function PATCH(request: Request) {
  try {
    const actor = await requireApiActor({ allowedRoles: ["PLATFORM_ADMIN"] });
    const body = await request.json();
    const parsed = accountStatusUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const account = await updateAccountStatus(actor, parsed.data);
    return NextResponse.json({ account });
  } catch (error) {
    return handleApiError(error);
  }
}
