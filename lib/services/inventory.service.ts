import crypto from "node:crypto";
import type { BloodComponent, BloodGroup, UnitStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";
import {
  computeDefaultExpiryDate,
  getExpirySeverity,
  LOW_STOCK_THRESHOLD,
} from "@/lib/config/clinical";
import {
  assertActorAccess,
  assertFacilityOwnership,
  FACILITY_ADMIN_ROLES,
  type AuthenticatedActor,
} from "@/lib/rbac";
import { ServiceError } from "@/lib/validators/admin";
import {
  BLOOD_COMPONENTS,
  validateUnitTransition,
  type CreateUnitInput,
  type UpdateUnitStatusInput,
} from "@/lib/validators/inventory";
import { BLOOD_GROUPS } from "@/lib/validators/registration";

function requireVerifiedFacilityActor(actor: AuthenticatedActor) {
  const verified = assertActorAccess(actor, {
    allowedRoles: FACILITY_ADMIN_ROLES,
    requireVerifiedFacility: true,
  });
  return verified.facility!;
}

function generateUnitCode(facilityName: string): string {
  const initials = facilityName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("")
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 3) || "FAC";

  const year = new Date().getUTCFullYear();
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `HF-${initials}-${year}-${suffix}`;
}

export interface ListUnitsFilters {
  bloodGroup?: BloodGroup;
  component?: BloodComponent;
  status?: UnitStatus;
  search?: string;
}

/**
 * Lists units owned by the authenticated verified facility (BR-03, BR-07).
 * Sorted earliest expiry first (FEFO visibility).
 */
export async function listFacilityUnits(
  actor: AuthenticatedActor,
  filters: ListUnitsFilters = {}
) {
  const facility = requireVerifiedFacilityActor(actor);

  const units = await db.bloodUnit.findMany({
    where: {
      facilityId: facility.id,
      ...(filters.bloodGroup ? { bloodGroup: filters.bloodGroup } : {}),
      ...(filters.component ? { component: filters.component } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.search
        ? { unitCode: { contains: filters.search, mode: "insensitive" } }
        : {}),
    },
    orderBy: [{ expiryDate: "asc" }, { createdAt: "desc" }],
    include: {
      request: {
        select: { id: true, requestCode: true, status: true },
      },
    },
  });

  const now = new Date();
  return units.map((unit) => ({
    ...unit,
    expirySeverity: getExpirySeverity(
      unit.component,
      unit.expiryDate,
      unit.status,
      now
    ),
  }));
}

/**
 * Creates a new blood unit for the verified facility and records an audit entry (BR-08, BR-09, BR-16).
 */
export async function addFacilityUnit(
  actor: AuthenticatedActor,
  input: CreateUnitInput
) {
  const facility = requireVerifiedFacilityActor(actor);

  const expiryDate =
    input.expiryDate ??
    computeDefaultExpiryDate(input.component, input.collectionDate);

  if (expiryDate.getTime() <= input.collectionDate.getTime()) {
    throw new ServiceError(
      "Expiry date must be strictly after collection date (BR-08).",
      400,
      "INVALID_EXPIRY_DATE"
    );
  }

  const unitCode = (input.unitCode ?? generateUnitCode(facility.name)).toUpperCase();

  const existing = await db.bloodUnit.findUnique({
    where: { unitCode },
    select: { id: true },
  });

  if (existing) {
    throw new ServiceError(
      `Unit code "${unitCode}" already exists.`,
      409,
      "DUPLICATE_UNIT_CODE"
    );
  }

  return db.$transaction(async (tx) => {
    const created = await tx.bloodUnit.create({
      data: {
        unitCode,
        facilityId: facility.id,
        bloodGroup: input.bloodGroup,
        component: input.component,
        collectionDate: input.collectionDate,
        expiryDate,
        status: input.status,
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        action: "UNIT_ADDED",
        entity: "BloodUnit",
        entityId: created.id,
        details: {
          unitCode: created.unitCode,
          facilityId: facility.id,
          bloodGroup: created.bloodGroup,
          component: created.component,
          status: created.status,
          expiryDate: created.expiryDate.toISOString(),
        },
      },
      tx
    );

    return {
      ...created,
      expirySeverity: getExpirySeverity(
        created.component,
        created.expiryDate,
        created.status
      ),
    };
  });
}

/**
 * Transitions a facility unit's lifecycle status with ownership & audit checks (BR-07, BR-10, BR-16).
 */
export async function updateFacilityUnitStatus(
  actor: AuthenticatedActor,
  unitId: string,
  input: UpdateUnitStatusInput
) {
  requireVerifiedFacilityActor(actor);

  const unit = await db.bloodUnit.findUnique({
    where: { id: unitId },
    select: {
      id: true,
      unitCode: true,
      facilityId: true,
      status: true,
      requestId: true,
      component: true,
      expiryDate: true,
    },
  });

  if (!unit) {
    throw new ServiceError("Blood unit not found.", 404, "UNIT_NOT_FOUND");
  }

  assertFacilityOwnership(actor, unit.facilityId);
  validateUnitTransition(unit.status, input.status, {
    allowRequestManaged: false,
  });

  return db.$transaction(async (tx) => {
    const updated = await tx.bloodUnit.update({
      where: { id: unit.id },
      data: {
        status: input.status,
        ...(unit.status === "RESERVED" && input.status === "EXPIRED"
          ? { requestId: null }
          : {}),
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        action: "UNIT_STATUS_CHANGED",
        entity: "BloodUnit",
        entityId: updated.id,
        details: {
          unitCode: updated.unitCode,
          fromStatus: unit.status,
          toStatus: updated.status,
          reason: input.reason ?? null,
        },
      },
      tx
    );

    return {
      ...updated,
      expirySeverity: getExpirySeverity(
        updated.component,
        updated.expiryDate,
        updated.status
      ),
    };
  });
}

export interface GroupStockSummary {
  bloodGroup: BloodGroup;
  usableUnits: number;
  reservedUnits: number;
  isLowStock: boolean;
  byComponent: Record<BloodComponent, number>;
}

/**
 * Computes real-time stock aggregates from database BloodUnit records (BR-13, BR-15).
 */
export async function getFacilityStockSummary(actor: AuthenticatedActor) {
  const facility = requireVerifiedFacilityActor(actor);
  const now = new Date();

  const units = await db.bloodUnit.findMany({
    where: {
      facilityId: facility.id,
      status: { in: ["COLLECTED", "STORED", "RESERVED", "EXPIRED"] },
    },
    orderBy: { expiryDate: "asc" },
  });

  const groupMap = new Map<BloodGroup, GroupStockSummary>();
  for (const bg of BLOOD_GROUPS) {
    groupMap.set(bg, {
      bloodGroup: bg,
      usableUnits: 0,
      reservedUnits: 0,
      isLowStock: true,
      byComponent: {
        WHOLE_BLOOD: 0,
        PACKED_RED_CELLS: 0,
        FRESH_FROZEN_PLASMA: 0,
        PLATELETS: 0,
      },
    });
  }

  let totalUsableUnits = 0;
  let totalReservedUnits = 0;
  let totalCollectedUnits = 0;
  let totalExpiredUnits = 0;

  const expiringWatchlist: Array<{
    id: string;
    unitCode: string;
    bloodGroup: BloodGroup;
    component: BloodComponent;
    status: UnitStatus;
    expiryDate: Date;
    severity: ReturnType<typeof getExpirySeverity>;
  }> = [];

  for (const unit of units) {
    const severity = getExpirySeverity(
      unit.component,
      unit.expiryDate,
      unit.status,
      now
    );
    const entry = groupMap.get(unit.bloodGroup)!;

    if (unit.status === "COLLECTED") {
      totalCollectedUnits += 1;
    }

    if (unit.status === "EXPIRED" || (severity.isExpired && unit.status !== "DISCARDED")) {
      totalExpiredUnits += 1;
      if (unit.status === "STORED" || unit.status === "RESERVED" || unit.status === "EXPIRED") {
        expiringWatchlist.push({
          id: unit.id,
          unitCode: unit.unitCode,
          bloodGroup: unit.bloodGroup,
          component: unit.component,
          status: unit.status,
          expiryDate: unit.expiryDate,
          severity,
        });
      }
      continue;
    }

    if (unit.status === "STORED") {
      totalUsableUnits += 1;
      entry.usableUnits += 1;
      entry.byComponent[unit.component] += 1;
    } else if (unit.status === "RESERVED") {
      totalReservedUnits += 1;
      entry.reservedUnits += 1;
    }

    if (
      (unit.status === "STORED" || unit.status === "RESERVED") &&
      (severity.color === "RED" || severity.color === "AMBER")
    ) {
      expiringWatchlist.push({
        id: unit.id,
        unitCode: unit.unitCode,
        bloodGroup: unit.bloodGroup,
        component: unit.component,
        status: unit.status,
        expiryDate: unit.expiryDate,
        severity,
      });
    }
  }

  const byBloodGroup = Array.from(groupMap.values()).map((row) => ({
    ...row,
    isLowStock: row.usableUnits < LOW_STOCK_THRESHOLD,
  }));

  return {
    facilityId: facility.id,
    facilityName: facility.name,
    lowStockThreshold: LOW_STOCK_THRESHOLD,
    totalUsableUnits,
    totalReservedUnits,
    totalCollectedUnits,
    totalExpiredUnits,
    expiringSoonCount: expiringWatchlist.length,
    lowStockGroups: byBloodGroup
      .filter((g) => g.isLowStock)
      .map((g) => g.bloodGroup),
    byBloodGroup,
    expiringWatchlist: expiringWatchlist.slice(0, 12),
    componentTotals: BLOOD_COMPONENTS.map((comp) => ({
      component: comp,
      usableUnits: byBloodGroup.reduce(
        (acc, g) => acc + g.byComponent[comp],
        0
      ),
    })),
  };
}
