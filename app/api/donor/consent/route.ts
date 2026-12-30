import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import { toggleDonorConsent } from "@/lib/services/donor.service";
import { consentToggleSchema } from "@/lib/validators/donor";

/**
 * POST /api/donor/consent — Grants or immediately withdraws donor contact consent (BR-25).
 */
export async function POST(request: Request) {
  try {
    const actor = await requireApiActor({ allowedRoles: ["INDIVIDUAL"] });
    const body = await request.json();
    const parsed = consentToggleSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await toggleDonorConsent(actor, parsed.data.action);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
