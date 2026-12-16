import type { BloodComponent, BloodGroup, UnitStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { handleApiError, requireApiActor } from "@/lib/auth";
import { FACILITY_ADMIN_ROLES } from "@/lib/rbac";
import {
  addFacilityUnit,
  listFacilityUnits,
} from "@/lib/services/inventory.service";
import {
  BLOOD_COMPONENTS,
  createUnitSchema,
  UNIT_STATUSES,
} from "@/lib/validators/inventory";
import { BLOOD_GROUPS } from "@/lib/validators/registration";

const VALID_GROUPS = new Set<string>(BLOOD_GROUPS);
const VALID_COMPONENTS = new Set<string>(BLOOD_COMPONENTS);
const VALID_STATUSES = new Set<string>(UNIT_STATUSES);

/**
 * GET /api/units — Lists blood units for the authenticated verified facility (BR-03, BR-07).
 */
export async function GET(request: Request) {
  try {
    const actor = await requireApiActor({
      allowedRoles: FACILITY_ADMIN_ROLES,
      requireVerifiedFacility: true,
    });

    const { searchParams } = new URL(request.url);
    const bgParam = searchParams.get("bloodGroup")?.toUpperCase();
    const compParam = searchParams.get("component")?.toUpperCase();
    const statusParam = searchParams.get("status")?.toUpperCase();
    const search = searchParams.get("search")?.trim() || undefined;

    const units = await listFacilityUnits(actor, {
      bloodGroup:
        bgParam && VALID_GROUPS.has(bgParam)
          ? (bgParam as BloodGroup)
          : undefined,
      component:
        compParam && VALID_COMPONENTS.has(compParam)
          ? (compParam as BloodComponent)
          : undefined,
      status:
        statusParam && VALID_STATUSES.has(statusParam)
          ? (statusParam as UnitStatus)
          : undefined,
      search,
    });

    return NextResponse.json({ units });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * POST /api/units — Adds a new blood unit to the authenticated verified facility (BR-08, BR-09, BR-16).
 */
export async function POST(request: Request) {
  try {
    const actor = await requireApiActor({
      allowedRoles: FACILITY_ADMIN_ROLES,
      requireVerifiedFacility: true,
    });

    const body = await request.json();
    const parsed = createUnitSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const unit = await addFacilityUnit(actor, parsed.data);
    return NextResponse.json({ unit }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
