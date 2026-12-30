import crypto from "node:crypto";
import type {
  BloodComponent,
  BloodGroup,
  RequestStatus,
  Role,
  TargetStatus,
  Urgency,
} from "@prisma/client";
import { db } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";
import {
  DEFAULT_SEARCH_RADIUS_KM,
  findPresetByCity,
} from "@/lib/config/locations";
import {
  assertActorAccess,
  FACILITY_ADMIN_ROLES,
  type AuthenticatedActor,
} from "@/lib/rbac";
import { BLOOD_GROUP_LABELS, COMPONENT_LABELS } from "@/lib/utils";
import { ServiceError } from "@/lib/validators/admin";
import {
  evaluateCloserFacilityClaim,
  filterAndSortNearbyFacilities,
  validateRequestTransition,
  type CreateRequestInput,
} from "@/lib/validators/requests";

const TX_OPTIONS = { maxWait: 10_000, timeout: 15_000 } as const;

function getRequesterNotificationLink(
  requesterRole: Role,
  requestId: string
): string {
  return FACILITY_ADMIN_ROLES.includes(requesterRole)
    ? `/facility/requests/${requestId}`
    : `/donor/requests/${requestId}`;
}

function generateRequestCode(): string {
  const num = 1000 + (crypto.randomBytes(2).readUInt16BE(0) % 9000);
  const suffix = crypto.randomBytes(1).toString("hex").toUpperCase();
  return `R-${num}${suffix}`;
}

function requireVerifiedFacilityForRequestAction(actor: AuthenticatedActor) {
  const verified = assertActorAccess(actor, {
    allowedRoles: FACILITY_ADMIN_ROLES,
    requireVerifiedFacility: true,
  });
  return verified.facility!;
}

/**
 * Resolves the caller's coordinates from facility, user profile, donor profile, or city preset.
 */
export async function resolveActorCoordinates(
  actor: AuthenticatedActor
): Promise<{ latitude: number; longitude: number; city: string | null } | null> {
  if (actor.facility) {
    if (actor.facility.latitude !== null && actor.facility.longitude !== null) {
      return {
        latitude: actor.facility.latitude,
        longitude: actor.facility.longitude,
        city: actor.facility.city,
      };
    }
    const preset = findPresetByCity(actor.facility.city);
    if (preset) {
      return {
        latitude: preset.latitude,
        longitude: preset.longitude,
        city: actor.facility.city,
      };
    }
  }

  if (actor.latitude !== null && actor.longitude !== null) {
    return {
      latitude: actor.latitude,
      longitude: actor.longitude,
      city: actor.city,
    };
  }

  const donor = await db.donorProfile.findUnique({
    where: { userId: actor.id },
    select: { latitude: true, longitude: true, city: true },
  });

  if (donor?.latitude !== null && donor?.latitude !== undefined && donor.longitude !== null && donor.longitude !== undefined) {
    return {
      latitude: donor.latitude,
      longitude: donor.longitude,
      city: donor.city,
    };
  }

  const fallbackPreset = findPresetByCity(actor.city ?? donor?.city);
  if (fallbackPreset) {
    return {
      latitude: fallbackPreset.latitude,
      longitude: fallbackPreset.longitude,
      city: actor.city ?? donor?.city ?? fallbackPreset.city,
    };
  }

  return null;
}

/**
 * Lists VERIFIED facilities within `radiusKm` of the caller, sorted nearest-first (BR-03, BR-24).
 */
export async function listVerifiedTargetFacilities(
  actor: AuthenticatedActor,
  radiusKm: number = DEFAULT_SEARCH_RADIUS_KM,
  overrideCoords?: { latitude: number; longitude: number } | null
) {
  assertActorAccess(actor);

  if (
    FACILITY_ADMIN_ROLES.includes(actor.role) &&
    actor.facility?.verificationStatus !== "VERIFIED"
  ) {
    throw new ServiceError(
      "Your facility must be verified before raising inter-facility requests (BR-03).",
      403,
      "FACILITY_NOT_VERIFIED"
    );
  }

  const verifiedFacilities = await db.facility.findMany({
    where: {
      verificationStatus: "VERIFIED",
      ...(actor.facility ? { id: { not: actor.facility.id } } : {}),
    },
    orderBy: [{ type: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      type: true,
      licenceNo: true,
      city: true,
      address: true,
      latitude: true,
      longitude: true,
    },
  });

  const origin = overrideCoords ?? (await resolveActorCoordinates(actor));
  if (!origin) {
    return verifiedFacilities.map((f) => ({ ...f, distanceKm: null as number | null }));
  }

  return filterAndSortNearbyFacilities(
    origin,
    verifiedFacilities,
    radiusKm,
    actor.facility?.id
  );
}

/**
 * Broadcasts a PENDING blood request to all VERIFIED facilities within `searchRadiusKm` (BR-05, BR-17, BR-24, BR-29).
 */
export async function createBloodRequest(
  actor: AuthenticatedActor,
  input: CreateRequestInput
) {
  assertActorAccess(actor);

  if (FACILITY_ADMIN_ROLES.includes(actor.role)) {
    requireVerifiedFacilityForRequestAction(actor);
  }

  const origin =
    input.latitude !== undefined && input.longitude !== undefined
      ? { latitude: input.latitude, longitude: input.longitude }
      : await resolveActorCoordinates(actor);

  if (!origin) {
    throw new ServiceError(
      "Location coordinates are required to broadcast to nearby facilities. Please update your location first.",
      400,
      "LOCATION_REQUIRED"
    );
  }

  const verifiedFacilities = await db.facility.findMany({
    where: {
      verificationStatus: "VERIFIED",
      ...(actor.facility ? { id: { not: actor.facility.id } } : {}),
    },
    select: {
      id: true,
      name: true,
      type: true,
      city: true,
      adminId: true,
      latitude: true,
      longitude: true,
    },
  });

  const nearbyTargets = filterAndSortNearbyFacilities(
    origin,
    verifiedFacilities,
    input.searchRadiusKm,
    actor.facility?.id
  );

  if (nearbyTargets.length === 0) {
    throw new ServiceError(
      `No verified facilities found within ${input.searchRadiusKm} km of your location. Try increasing the search radius.`,
      400,
      "NO_NEARBY_FACILITIES"
    );
  }

  const requestCode = generateRequestCode();

  return db.$transaction(async (tx) => {
    const created = await tx.bloodRequest.create({
      data: {
        requestCode,
        requesterId: actor.id,
        facilityId: null,
        bloodGroup: input.bloodGroup,
        component: input.component,
        unitsRequired: input.unitsRequired,
        urgency: input.urgency,
        status: "PENDING",
        searchRadiusKm: input.searchRadiusKm,
        requesterLat: origin.latitude,
        requesterLng: origin.longitude,
        targets: {
          create: nearbyTargets.map((fac) => ({
            facilityId: fac.id,
            distanceKm: fac.distanceKm,
            status: "PENDING",
          })),
        },
      },
      include: {
        targets: {
          orderBy: { distanceKm: "asc" },
          include: {
            facility: { select: { id: true, name: true, type: true, city: true } },
          },
        },
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        action: "REQUEST_CREATED",
        entity: "BloodRequest",
        entityId: created.id,
        details: {
          requestCode: created.requestCode,
          searchRadiusKm: input.searchRadiusKm,
          targetCount: nearbyTargets.length,
          nearestFacility: nearbyTargets[0]?.name ?? null,
          nearestDistanceKm: nearbyTargets[0]?.distanceKm ?? null,
          bloodGroup: created.bloodGroup,
          component: created.component,
          unitsRequired: created.unitsRequired,
          urgency: created.urgency,
        },
      },
      tx
    );

    await tx.notification.createMany({
      data: nearbyTargets.map((target) => ({
        userId: target.adminId,
        type: "NEW_BLOOD_REQUEST",
        title: `${created.urgency} nearby request (${created.requestCode})`,
        message: `${created.unitsRequired} unit(s) of ${BLOOD_GROUP_LABELS[created.bloodGroup]} ${COMPONENT_LABELS[created.component]} requested ${target.distanceKm} km away by ${actor.name}.`,
        link: `/facility/requests/${created.id}`,
      })),
    });

    return created;
  }, TX_OPTIONS);
}

/**
 * Lists requests scoped strictly to the caller's role and target/ownership (BR-22).
 */
export async function listRequestsForActor(
  actor: AuthenticatedActor,
  scope: "all" | "incoming" | "outgoing" = "all"
) {
  assertActorAccess(actor);

  if (actor.role === "INDIVIDUAL") {
    return db.bloodRequest.findMany({
      where: { requesterId: actor.id },
      orderBy: { createdAt: "desc" },
      include: {
        facility: { select: { id: true, name: true, type: true, city: true } },
        requester: { select: { id: true, name: true, role: true } },
        targets: {
          orderBy: { distanceKm: "asc" },
          select: {
            id: true,
            facilityId: true,
            distanceKm: true,
            status: true,
          },
        },
      },
    });
  }

  if (FACILITY_ADMIN_ROLES.includes(actor.role)) {
    const facility = requireVerifiedFacilityForRequestAction(actor);

    const where =
      scope === "incoming"
        ? {
            OR: [
              { facilityId: facility.id },
              {
                targets: {
                  some: { facilityId: facility.id },
                },
              },
            ],
          }
        : scope === "outgoing"
          ? { requesterId: actor.id }
          : {
              OR: [
                { facilityId: facility.id },
                { requesterId: actor.id },
                { targets: { some: { facilityId: facility.id } } },
              ],
            };

    const rows = await db.bloodRequest.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: {
        facility: { select: { id: true, name: true, type: true, city: true } },
        requester: { select: { id: true, name: true, role: true } },
        targets: {
          orderBy: { distanceKm: "asc" },
          select: {
            id: true,
            facilityId: true,
            distanceKm: true,
            status: true,
          },
        },
      },
    });

    if (scope !== "incoming") {
      return rows;
    }

    // In incoming queue, keep requests addressed to this facility, PENDING for it,
    // ACCEPTED by a farther facility (so this closer facility can take over!), or previously responded to by it.
    return rows.filter((req) => {
      const myTarget = req.targets.find((t) => t.facilityId === facility.id);
      if (req.facilityId === facility.id) return true;
      if (!myTarget) return false;
      if (req.status === "PENDING") return true;
      if (
        req.status === "ACCEPTED" &&
        myTarget.status !== "DECLINED" &&
        req.assignedDistanceKm !== null &&
        myTarget.distanceKm < req.assignedDistanceKm
      ) {
        return true;
      }
      return myTarget.status === "DECLINED" || myTarget.status === "SUPERSEDED";
    });
  }

  return db.bloodRequest.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      facility: { select: { id: true, name: true, type: true, city: true } },
      requester: { select: { id: true, name: true, role: true } },
      targets: {
        orderBy: { distanceKm: "asc" },
        select: {
          id: true,
          facilityId: true,
          distanceKm: true,
          status: true,
        },
      },
    },
  });
}

/**
 * Fetches request details enforcing requester/targeted-facility ownership and BR-28 privacy.
 */
export async function getRequestDetailsForActor(
  actor: AuthenticatedActor,
  requestId: string
) {
  assertActorAccess(actor);

  const req = await db.bloodRequest.findUnique({
    where: { id: requestId },
    include: {
      facility: {
        select: { id: true, name: true, type: true, city: true, address: true },
      },
      requester: {
        select: { id: true, name: true, email: true, role: true },
      },
      targets: {
        orderBy: { distanceKm: "asc" },
        include: {
          facility: {
            select: { id: true, name: true, type: true, city: true },
          },
        },
      },
      reservedUnits: {
        orderBy: { expiryDate: "asc" },
        select: {
          id: true,
          unitCode: true,
          bloodGroup: true,
          component: true,
          expiryDate: true,
          status: true,
        },
      },
    },
  });

  if (!req) {
    throw new ServiceError("Blood request not found.", 404, "REQUEST_NOT_FOUND");
  }

  const myTarget = actor.facility
    ? req.targets.find((t) => t.facilityId === actor.facility!.id) ?? null
    : null;

  const isRequester = req.requesterId === actor.id;
  const isAssignedFacilityAdmin =
    FACILITY_ADMIN_ROLES.includes(actor.role) &&
    req.facilityId !== null &&
    actor.facility?.id === req.facilityId;
  const isTargetedFacilityAdmin =
    FACILITY_ADMIN_ROLES.includes(actor.role) && myTarget !== null;
  const isPlatformAdmin = actor.role === "PLATFORM_ADMIN";

  if (
    !isRequester &&
    !isAssignedFacilityAdmin &&
    !isTargetedFacilityAdmin &&
    !isPlatformAdmin
  ) {
    throw new ServiceError(
      "You do not have permission to view this blood request (BR-22).",
      403,
      "FORBIDDEN_OWNERSHIP"
    );
  }

  const canCloserTakeOver =
    isTargetedFacilityAdmin &&
    !isAssignedFacilityAdmin &&
    req.status === "ACCEPTED" &&
    myTarget !== null &&
    myTarget.status !== "DECLINED" &&
    req.assignedDistanceKm !== null &&
    myTarget.distanceKm < req.assignedDistanceKm;

  const canFacilityActOnPending =
    isTargetedFacilityAdmin &&
    req.status === "PENDING" &&
    myTarget !== null &&
    myTarget.status === "PENDING";

  const canAcceptOrPreview = canFacilityActOnPending || canCloserTakeOver;

  const timeline = await db.auditLog.findMany({
    where: { entity: "BloodRequest", entityId: req.id },
    orderBy: { timestamp: "asc" },
    include: {
      user: { select: { name: true, role: true } },
    },
  });

  const fefoPreviewUnits =
    canAcceptOrPreview && actor.facility
      ? await db.bloodUnit.findMany({
          where: {
            facilityId: actor.facility.id,
            bloodGroup: req.bloodGroup,
            component: req.component,
            status: "STORED",
            expiryDate: { gt: new Date() },
          },
          orderBy: { expiryDate: "asc" },
          take: req.unitsRequired,
          select: {
            id: true,
            unitCode: true,
            expiryDate: true,
            status: true,
          },
        })
      : [];

  const totalEligibleStock =
    canAcceptOrPreview && actor.facility
      ? await db.bloodUnit.count({
          where: {
            facilityId: actor.facility.id,
            bloodGroup: req.bloodGroup,
            component: req.component,
            status: "STORED",
            expiryDate: { gt: new Date() },
          },
        })
      : null;

  return {
    id: req.id,
    requestCode: req.requestCode,
    bloodGroup: req.bloodGroup,
    component: req.component,
    unitsRequired: req.unitsRequired,
    urgency: req.urgency,
    status: req.status,
    reason: req.reason,
    searchRadiusKm: req.searchRadiusKm,
    assignedDistanceKm: req.assignedDistanceKm,
    createdAt: req.createdAt,
    updatedAt: req.updatedAt,
    facility: req.facility,
    requester: {
      id: req.requester.id,
      name: req.requester.name,
      role: req.requester.role,
    },
    targets: req.targets.map((t) => ({
      id: t.id,
      facilityId: t.facilityId,
      facilityName: t.facility.name,
      facilityType: t.facility.type,
      city: t.facility.city,
      distanceKm: t.distanceKm,
      status: t.status,
      declineReason: t.declineReason,
    })),
    myTarget: myTarget
      ? {
          id: myTarget.id,
          distanceKm: myTarget.distanceKm,
          status: myTarget.status,
          declineReason: myTarget.declineReason,
        }
      : null,
    isAssignedFacilityAdmin,
    isTargetedFacilityAdmin,
    canAccept: canAcceptOrPreview,
    canCloserTakeOver,
    canDecline: canFacilityActOnPending,
    reservedUnitCount: req.reservedUnits.length,
    reservedUnits: isAssignedFacilityAdmin ? req.reservedUnits : [],
    fefoPreviewUnits: canAcceptOrPreview ? fefoPreviewUnits : [],
    totalEligibleStock,
    timeline,
  };
}

interface LockedRequestRow {
  id: string;
  requestCode: string;
  requesterId: string;
  requesterRole: Role;
  facilityId: string | null;
  assignedDistanceKm: number | null;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  unitsRequired: number;
  urgency: Urgency;
  status: RequestStatus;
}

interface LockedTargetRow {
  id: string;
  distanceKm: number;
  status: TargetStatus;
}

interface LockedUnitRow {
  id: string;
  unitCode: string;
  expiryDate: Date;
}

/**
 * Atomically accepts a nearby broadcast request with FEFO reservation.
 * If another farther facility already accepted (and not yet fulfilled), a strictly closer
 * targeted facility can take over in the same transaction, releasing the farther facility's
 * reserved units back to STORED (BR-10, BR-11, BR-12, BR-13, BR-14, BR-20).
 */
export async function acceptRequestWithFefoReservation(
  actor: AuthenticatedActor,
  requestId: string
) {
  const callerFacility = requireVerifiedFacilityForRequestAction(actor);

  return db.$transaction(async (tx) => {
    const lockedRequests = await tx.$queryRaw<LockedRequestRow[]>`
      SELECT r.id, r."requestCode", r."requesterId", u.role AS "requesterRole", r."facilityId", r."assignedDistanceKm", r."bloodGroup", r.component, r."unitsRequired", r.urgency, r.status
      FROM "BloodRequest" r
      JOIN "User" u ON u.id = r."requesterId"
      WHERE r.id = ${requestId}
      FOR UPDATE OF r
    `;

    const req = lockedRequests[0];
    if (!req) {
      throw new ServiceError("Blood request not found.", 404, "REQUEST_NOT_FOUND");
    }

    const lockedTargets = await tx.$queryRaw<LockedTargetRow[]>`
      SELECT id, "distanceKm", status
      FROM "BloodRequestTarget"
      WHERE "requestId" = ${req.id}
        AND "facilityId" = ${callerFacility.id}
      FOR UPDATE
    `;

    const myTarget = lockedTargets[0];
    if (!myTarget) {
      throw new ServiceError(
        "Your facility was not targeted by this nearby broadcast request.",
        403,
        "FORBIDDEN_OWNERSHIP"
      );
    }

    if (myTarget.status === "DECLINED") {
      throw new ServiceError(
        "Your facility already declined this request.",
        409,
        "TARGET_ALREADY_DECLINED"
      );
    }

    if (req.facilityId === callerFacility.id && req.status === "ACCEPTED") {
      throw new ServiceError(
        "Your facility has already accepted this request.",
        409,
        "ALREADY_ACCEPTED_BY_YOU"
      );
    }

    const claimMode = evaluateCloserFacilityClaim(
      req.status,
      req.assignedDistanceKm,
      myTarget.distanceKm
    );

    const lockedUnits = await tx.$queryRaw<LockedUnitRow[]>`
      SELECT id, "unitCode", "expiryDate"
      FROM "BloodUnit"
      WHERE "facilityId" = ${callerFacility.id}
        AND "bloodGroup" = ${req.bloodGroup}::"BloodGroup"
        AND component = ${req.component}::"BloodComponent"
        AND status = 'STORED'::"UnitStatus"
        AND "expiryDate" > NOW()
      ORDER BY "expiryDate" ASC
      LIMIT ${req.unitsRequired}
      FOR UPDATE SKIP LOCKED
    `;

    if (lockedUnits.length < req.unitsRequired) {
      throw new ServiceError(
        `Insufficient non-expired stock to reserve ${req.unitsRequired} unit(s) (available: ${lockedUnits.length}). Decline with a reason instead (BR-20).`,
        409,
        "INSUFFICIENT_STOCK"
      );
    }

    let previousFacilityId: string | null = null;
    if (claimMode === "CLOSER_OVERRIDE" && req.facilityId) {
      previousFacilityId = req.facilityId;

      // Release previous farther facility's reserved units back to STORED (BR-10)
      await tx.bloodUnit.updateMany({
        where: {
          requestId: req.id,
          facilityId: previousFacilityId,
          status: "RESERVED",
        },
        data: {
          status: "STORED",
          requestId: null,
        },
      });

      await tx.bloodRequestTarget.updateMany({
        where: {
          requestId: req.id,
          facilityId: previousFacilityId,
        },
        data: { status: "SUPERSEDED" },
      });
    }

    const unitIds = lockedUnits.map((u) => u.id);
    const unitCodes = lockedUnits.map((u) => u.unitCode);

    await tx.bloodUnit.updateMany({
      where: { id: { in: unitIds } },
      data: {
        status: "RESERVED",
        requestId: req.id,
      },
    });

    await tx.bloodRequestTarget.update({
      where: { id: myTarget.id },
      data: { status: "ACCEPTED" },
    });

    const updatedRequest = await tx.bloodRequest.update({
      where: { id: req.id },
      data: {
        status: "ACCEPTED",
        facilityId: callerFacility.id,
        assignedDistanceKm: myTarget.distanceKm,
        reason: null,
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        action:
          claimMode === "CLOSER_OVERRIDE"
            ? "REQUEST_REASSIGNED_CLOSER_FACILITY"
            : "REQUEST_ACCEPTED",
        entity: "BloodRequest",
        entityId: req.id,
        details: {
          requestCode: req.requestCode,
          facilityId: callerFacility.id,
          facilityName: callerFacility.name,
          distanceKm: myTarget.distanceKm,
          previousFacilityId,
          reservedUnitIds: unitIds,
          reservedUnitCodes: unitCodes,
        },
      },
      tx
    );

    if (previousFacilityId) {
      const prevFacility = await tx.facility.findUnique({
        where: { id: previousFacilityId },
        select: { adminId: true },
      });
      if (prevFacility) {
        await tx.notification.create({
          data: {
            userId: prevFacility.adminId,
            type: "REQUEST_SUPERSEDED_CLOSER",
            title: `Request ${req.requestCode} reassigned to closer facility`,
            message: `A closer facility (${callerFacility.name}, ${myTarget.distanceKm} km away) accepted ${req.requestCode}. Your reserved units were released back to stock.`,
            link: `/facility/requests/${req.id}`,
          },
        });
      }
    }

    await tx.notification.create({
      data: {
        userId: req.requesterId,
        type: "REQUEST_STATUS_CHANGED",
        title:
          claimMode === "CLOSER_OVERRIDE"
            ? `Closer facility accepted ${req.requestCode}`
            : `Request ${req.requestCode} accepted`,
        message: `${req.unitsRequired} unit(s) of ${BLOOD_GROUP_LABELS[req.bloodGroup]} ${COMPONENT_LABELS[req.component]} reserved at ${callerFacility.name} (${myTarget.distanceKm} km away).`,
        link: getRequesterNotificationLink(req.requesterRole, req.id),
      },
    });

    return {
      request: updatedRequest,
      reservedUnits: lockedUnits,
      claimMode,
    };
  }, TX_OPTIONS);
}

/**
 * Declines a PENDING broadcast target for the caller's facility.
 * Automatically rejects the overall request only if all nearby facilities have declined (BR-21).
 */
export async function rejectBloodRequest(
  actor: AuthenticatedActor,
  requestId: string,
  reason: string
) {
  const callerFacility = requireVerifiedFacilityForRequestAction(actor);

  return db.$transaction(async (tx) => {
    const lockedRequests = await tx.$queryRaw<LockedRequestRow[]>`
      SELECT r.id, r."requestCode", r."requesterId", u.role AS "requesterRole", r."facilityId", r."assignedDistanceKm", r."bloodGroup", r.component, r."unitsRequired", r.urgency, r.status
      FROM "BloodRequest" r
      JOIN "User" u ON u.id = r."requesterId"
      WHERE r.id = ${requestId}
      FOR UPDATE OF r
    `;

    const req = lockedRequests[0];
    if (!req) {
      throw new ServiceError("Blood request not found.", 404, "REQUEST_NOT_FOUND");
    }

    const lockedTargets = await tx.$queryRaw<LockedTargetRow[]>`
      SELECT id, "distanceKm", status
      FROM "BloodRequestTarget"
      WHERE "requestId" = ${req.id}
        AND "facilityId" = ${callerFacility.id}
      FOR UPDATE
    `;

    const myTarget = lockedTargets[0];
    if (!myTarget) {
      throw new ServiceError(
        "Your facility was not targeted by this request.",
        403,
        "FORBIDDEN_OWNERSHIP"
      );
    }

    validateRequestTransition(req.status, "REJECTED");

    if (myTarget.status !== "PENDING") {
      throw new ServiceError(
        "Your facility has already responded to this request.",
        409,
        "TARGET_ALREADY_RESPONDED"
      );
    }

    const trimmedReason = reason.trim();

    await tx.bloodRequestTarget.update({
      where: { id: myTarget.id },
      data: {
        status: "DECLINED",
        declineReason: trimmedReason,
      },
    });

    const remainingPending = await tx.bloodRequestTarget.count({
      where: {
        requestId: req.id,
        status: "PENDING",
      },
    });

    let updatedRequest = await tx.bloodRequest.findUniqueOrThrow({
      where: { id: req.id },
    });

    if (remainingPending === 0) {
      updatedRequest = await tx.bloodRequest.update({
        where: { id: req.id },
        data: {
          status: "REJECTED",
          reason: trimmedReason,
        },
      });

      await recordAuditLog(
        {
          userId: actor.id,
          action: "REQUEST_REJECTED",
          entity: "BloodRequest",
          entityId: req.id,
          details: {
            requestCode: req.requestCode,
            facilityId: callerFacility.id,
            reason: trimmedReason,
            allNearbyDeclined: true,
          },
        },
        tx
      );

      await tx.notification.create({
        data: {
          userId: req.requesterId,
          type: "REQUEST_STATUS_CHANGED",
          title: `Request ${req.requestCode} unavailable`,
          message: `All nearby facilities declined ${req.requestCode}. Last reason: ${trimmedReason}`,
          link: getRequesterNotificationLink(req.requesterRole, req.id),
        },
      });
    } else {
      await recordAuditLog(
        {
          userId: actor.id,
          action: "REQUEST_TARGET_DECLINED",
          entity: "BloodRequest",
          entityId: req.id,
          details: {
            requestCode: req.requestCode,
            facilityId: callerFacility.id,
            facilityName: callerFacility.name,
            reason: trimmedReason,
            remainingPendingTargets: remainingPending,
          },
        },
        tx
      );
    }

    return updatedRequest;
  }, TX_OPTIONS);
}

/**
 * Atomically fulfils an ACCEPTED request by issuing its exact reserved units (BR-13, BR-14, BR-19, BR-23, BR-29).
 */
export async function fulfilBloodRequest(
  actor: AuthenticatedActor,
  requestId: string
) {
  const callerFacility = requireVerifiedFacilityForRequestAction(actor);

  return db.$transaction(async (tx) => {
    const lockedRequests = await tx.$queryRaw<LockedRequestRow[]>`
      SELECT r.id, r."requestCode", r."requesterId", u.role AS "requesterRole", r."facilityId", r."assignedDistanceKm", r."bloodGroup", r.component, r."unitsRequired", r.urgency, r.status
      FROM "BloodRequest" r
      JOIN "User" u ON u.id = r."requesterId"
      WHERE r.id = ${requestId}
      FOR UPDATE OF r
    `;

    const req = lockedRequests[0];
    if (!req) {
      throw new ServiceError("Blood request not found.", 404, "REQUEST_NOT_FOUND");
    }

    if (req.facilityId !== callerFacility.id) {
      throw new ServiceError(
        "Only the currently assigned facility administrator can fulfil this request (BR-22).",
        403,
        "FORBIDDEN_OWNERSHIP"
      );
    }

    validateRequestTransition(req.status, "FULFILLED");

    const reservedUnits = await tx.$queryRaw<LockedUnitRow[]>`
      SELECT id, "unitCode", "expiryDate"
      FROM "BloodUnit"
      WHERE "requestId" = ${req.id}
        AND "facilityId" = ${callerFacility.id}
        AND status = 'RESERVED'::"UnitStatus"
        AND "expiryDate" > NOW()
      FOR UPDATE
    `;

    if (reservedUnits.length !== req.unitsRequired) {
      throw new ServiceError(
        `Cannot fulfil request: expected ${req.unitsRequired} valid reserved unit(s), found ${reservedUnits.length}.`,
        409,
        "RESERVED_UNITS_MISMATCH"
      );
    }

    const unitIds = reservedUnits.map((u) => u.id);
    const unitCodes = reservedUnits.map((u) => u.unitCode);

    const updatedUnitsResult = await tx.bloodUnit.updateMany({
      where: {
        id: { in: unitIds },
        requestId: req.id,
        status: "RESERVED",
      },
      data: { status: "ISSUED" },
    });

    if (updatedUnitsResult.count !== req.unitsRequired) {
      throw new ServiceError(
        "Concurrent modification detected while issuing reserved units.",
        409,
        "CONCURRENT_ISSUE_CONFLICT"
      );
    }

    await tx.bloodRequestTarget.updateMany({
      where: {
        requestId: req.id,
        facilityId: { not: callerFacility.id },
        status: "PENDING",
      },
      data: { status: "SUPERSEDED" },
    });

    const updatedRequest = await tx.bloodRequest.update({
      where: { id: req.id },
      data: { status: "FULFILLED" },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        action: "REQUEST_FULFILLED",
        entity: "BloodRequest",
        entityId: req.id,
        details: {
          requestCode: req.requestCode,
          facilityId: callerFacility.id,
          issuedUnitIds: unitIds,
          issuedUnitCodes: unitCodes,
        },
      },
      tx
    );

    await tx.notification.create({
      data: {
        userId: req.requesterId,
        type: "REQUEST_STATUS_CHANGED",
        title: `Request ${req.requestCode} fulfilled`,
        message: `${req.unitsRequired} reserved unit(s) have been issued by ${callerFacility.name}.`,
        link: getRequesterNotificationLink(req.requesterRole, req.id),
      },
    });

    return {
      request: updatedRequest,
      issuedUnits: reservedUnits,
    };
  }, TX_OPTIONS);
}
