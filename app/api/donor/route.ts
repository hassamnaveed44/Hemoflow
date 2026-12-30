import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import {
  getDonorProfileForActor,
  upsertDonorProfileForActor,
} from "@/lib/services/donor.service";
import { donorProfileSchema } from "@/lib/validators/donor";

/**
 * GET /api/donor — Returns the individual's donor profile, consent state, and eligibility check.
 */
export async function GET() {
  try {
    const actor = await requireApiActor({ allowedRoles: ["INDIVIDUAL"] });
    const data = await getDonorProfileForActor(actor);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}

async function handleUpsert(request: Request) {
  try {
    const actor = await requireApiActor({ allowedRoles: ["INDIVIDUAL"] });
    const body = await request.json();
    const parsed = donorProfileSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await upsertDonorProfileForActor(actor, parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  return handleUpsert(request);
}

export async function PATCH(request: Request) {
  return handleUpsert(request);
}
