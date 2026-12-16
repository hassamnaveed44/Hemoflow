import crypto from "node:crypto";
import type {
  BloodComponent,
  BloodGroup,
  RequestStatus,
  Role,
  Urgency,
} from "@prisma/client";
import { db } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";
import {
  assertActorAccess,
  assertFacilityOwnership,
  FACILITY_ADMIN_ROLES,
  type AuthenticatedActor,
} from "@/lib/rbac";
import { BLOOD_GROUP_LABELS, COMPONENT_LABELS } from "@/lib/utils";
import { ServiceError } from "@/lib/validators/admin";
import {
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
 * Lists VERIFIED facilities available as request targets, excluding caller's own facility (BR-03, BR-24).
 */
export async function listVerifiedTargetFacilities(actor: AuthenticatedActor) {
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

  return db.facility.findMany({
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
    },
  });
}

/**
 * Creates a PENDING blood request addressed to a VERIFIED target facility (BR-03, BR-05, BR-17, BR-24, BR-29).
 */
export async function createBloodRequest(
  actor: AuthenticatedActor,
  input: CreateRequestInput
) {
  assertActorAccess(actor);

  const isFacilityAdmin = FACILITY_ADMIN_ROLES.includes(actor.role);
  if (isFacilityAdmin) {
    const callerFacility = requireVerifiedFacilityForRequestAction(actor);
    if (callerFacility.id === input.facilityId) {
      throw new ServiceError(
        "A facility cannot raise a blood request to itself (BR-24).",
        400,
        "CANNOT_REQUEST_SELF_FACILITY"
      );
    }
  }

  const targetFacility = await db.facility.findUnique({
    where: { id: input.facilityId },
    select: {
      id: true,
      name: true,
      adminId: true,
      verificationStatus: true,
    },
  });

  if (!targetFacility || targetFacility.verificationStatus !== "VERIFIED") {
    throw new ServiceError(
      "Requests can only be sent to verified facilities (BR-03).",
      400,
      "TARGET_FACILITY_NOT_VERIFIED"
    );
  }

  const requestCode = generateRequestCode();

  return db.$transaction(async (tx) => {
    const created = await tx.bloodRequest.create({
      data: {
        requestCode,
        requesterId: actor.id,
        facilityId: targetFacility.id,
        bloodGroup: input.bloodGroup,
        component: input.component,
        unitsRequired: input.unitsRequired,
        urgency: input.urgency,
        status: "PENDING",
      },
      include: {
        facility: {
          select: { id: true, name: true, type: true, city: true },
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
          facilityId: targetFacility.id,
          facilityName: targetFacility.name,
          bloodGroup: created.bloodGroup,
          component: created.component,
          unitsRequired: created.unitsRequired,
          urgency: created.urgency,
        },
      },
      tx
    );

    await tx.notification.create({
      data: {
        userId: targetFacility.adminId,
        type: "NEW_BLOOD_REQUEST",
        title: `${created.urgency} blood request (${created.requestCode})`,
        message: `${created.unitsRequired} unit(s) of ${BLOOD_GROUP_LABELS[created.bloodGroup]} ${COMPONENT_LABELS[created.component]} requested by ${actor.name}.`,
        link: `/facility/requests/${created.id}`,
      },
    });

    return created;
  });
}

/**
 * Lists requests scoped strictly to the caller's role and ownership (BR-22).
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
      },
    });
  }

  if (FACILITY_ADMIN_ROLES.includes(actor.role)) {
    const facility = requireVerifiedFacilityForRequestAction(actor);

    const where =
      scope === "incoming"
        ? { facilityId: facility.id }
        : scope === "outgoing"
          ? { requesterId: actor.id }
          : {
              OR: [{ facilityId: facility.id }, { requesterId: actor.id }],
            };

    return db.bloodRequest.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: {
        facility: { select: { id: true, name: true, type: true, city: true } },
        requester: { select: { id: true, name: true, role: true } },
        _count: { select: { reservedUnits: true } },
      },
    });
  }

  // PLATFORM_ADMIN read-all
  return db.bloodRequest.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      facility: { select: { id: true, name: true, type: true, city: true } },
      requester: { select: { id: true, name: true, role: true } },
    },
  });
}

/**
 * Fetches request details enforcing requester/facility ownership and BR-28 privacy.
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

  const isRequester = req.requesterId === actor.id;
  const isAddressedFacilityAdmin =
    FACILITY_ADMIN_ROLES.includes(actor.role) &&
    actor.facility?.id === req.facilityId;
  const isPlatformAdmin = actor.role === "PLATFORM_ADMIN";

  if (!isRequester && !isAddressedFacilityAdmin && !isPlatformAdmin) {
    throw new ServiceError(
      "You do not have permission to view this blood request (BR-22).",
      403,
      "FORBIDDEN_OWNERSHIP"
    );
  }

  const timeline = await db.auditLog.findMany({
    where: { entity: "BloodRequest", entityId: req.id },
    orderBy: { timestamp: "asc" },
    include: {
      user: { select: { name: true, role: true } },
    },
  });

  // For the addressed facility admin while PENDING, preview FEFO eligible units (BR-12, BR-13)
  const fefoPreviewUnits =
    isAddressedFacilityAdmin && req.status === "PENDING"
      ? await db.bloodUnit.findMany({
          where: {
            facilityId: req.facilityId,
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
    isAddressedFacilityAdmin && req.status === "PENDING"
      ? await db.bloodUnit.count({
          where: {
            facilityId: req.facilityId,
            bloodGroup: req.bloodGroup,
            component: req.component,
            status: "STORED",
            expiryDate: { gt: new Date() },
          },
        })
      : null;

  // Enforce BR-28: Individuals never see unit-level inventory records (unitCodes)
  return {
    id: req.id,
    requestCode: req.requestCode,
    bloodGroup: req.bloodGroup,
    component: req.component,
    unitsRequired: req.unitsRequired,
    urgency: req.urgency,
    status: req.status,
    reason: req.reason,
    createdAt: req.createdAt,
    updatedAt: req.updatedAt,
    facility: req.facility,
    requester: {
      id: req.requester.id,
      name: req.requester.name,
      role: req.requester.role,
    },
    isAddressedFacilityAdmin,
    reservedUnitCount: req.reservedUnits.length,
    reservedUnits: isAddressedFacilityAdmin ? req.reservedUnits : [],
    fefoPreviewUnits: isAddressedFacilityAdmin ? fefoPreviewUnits : [],
    totalEligibleStock,
    timeline,
  };
}

interface LockedRequestRow {
  id: string;
  requestCode: string;
  requesterId: string;
  requesterRole: Role;
  facilityId: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  unitsRequired: number;
  urgency: Urgency;
  status: RequestStatus;
}

interface LockedUnitRow {
  id: string;
  unitCode: string;
  expiryDate: Date;
}

/**
 * Atomically accepts a PENDING request and reserves earliest-expiring eligible units
 * using PostgreSQL row locks (`FOR UPDATE SKIP LOCKED`) (BR-11, BR-12, BR-13, BR-14, BR-19, BR-20).
 */
export async function acceptRequestWithFefoReservation(
  actor: AuthenticatedActor,
  requestId: string
) {
  requireVerifiedFacilityForRequestAction(actor);

  return db.$transaction(async (tx) => {
    const lockedRequests = await tx.$queryRaw<LockedRequestRow[]>`
      SELECT r.id, r."requestCode", r."requesterId", u.role AS "requesterRole", r."facilityId", r."bloodGroup", r.component, r."unitsRequired", r.urgency, r.status
      FROM "BloodRequest" r
      JOIN "User" u ON u.id = r."requesterId"
      WHERE r.id = ${requestId}
      FOR UPDATE OF r
    `;

    const req = lockedRequests[0];
    if (!req) {
      throw new ServiceError("Blood request not found.", 404, "REQUEST_NOT_FOUND");
    }

    assertFacilityOwnership(actor, req.facilityId);
    validateRequestTransition(req.status, "ACCEPTED");

    const lockedUnits = await tx.$queryRaw<LockedUnitRow[]>`
      SELECT id, "unitCode", "expiryDate"
      FROM "BloodUnit"
      WHERE "facilityId" = ${req.facilityId}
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
        `Insufficient non-expired stock to reserve ${req.unitsRequired} unit(s) (available: ${lockedUnits.length}). Reject or mark unavailable with a reason (BR-20).`,
        409,
        "INSUFFICIENT_STOCK"
      );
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

    const updatedRequest = await tx.bloodRequest.update({
      where: { id: req.id },
      data: { status: "ACCEPTED", reason: null },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        action: "REQUEST_ACCEPTED",
        entity: "BloodRequest",
        entityId: req.id,
        details: {
          requestCode: req.requestCode,
          reservedUnitIds: unitIds,
          reservedUnitCodes: unitCodes,
        },
      },
      tx
    );

    await tx.notification.create({
      data: {
        userId: req.requesterId,
        type: "REQUEST_STATUS_CHANGED",
        title: `Request ${req.requestCode} accepted`,
        message: `${req.unitsRequired} unit(s) of ${BLOOD_GROUP_LABELS[req.bloodGroup]} ${COMPONENT_LABELS[req.component]} reserved at ${actor.facility!.name}.`,
        link: getRequesterNotificationLink(req.requesterRole, req.id),
      },
    });

    return {
      request: updatedRequest,
      reservedUnits: lockedUnits,
    };
  }, TX_OPTIONS);
}

/**
 * Rejects a PENDING request with a mandatory reason (BR-19, BR-21, BR-22, BR-29).
 */
export async function rejectBloodRequest(
  actor: AuthenticatedActor,
  requestId: string,
  reason: string
) {
  requireVerifiedFacilityForRequestAction(actor);

  return db.$transaction(async (tx) => {
    const lockedRequests = await tx.$queryRaw<LockedRequestRow[]>`
      SELECT r.id, r."requestCode", r."requesterId", u.role AS "requesterRole", r."facilityId", r."bloodGroup", r.component, r."unitsRequired", r.urgency, r.status
      FROM "BloodRequest" r
      JOIN "User" u ON u.id = r."requesterId"
      WHERE r.id = ${requestId}
      FOR UPDATE OF r
    `;

    const req = lockedRequests[0];
    if (!req) {
      throw new ServiceError("Blood request not found.", 404, "REQUEST_NOT_FOUND");
    }

    assertFacilityOwnership(actor, req.facilityId);
    validateRequestTransition(req.status, "REJECTED");

    const trimmedReason = reason.trim();
    const updatedRequest = await tx.bloodRequest.update({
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
          reason: trimmedReason,
        },
      },
      tx
    );

    await tx.notification.create({
      data: {
        userId: req.requesterId,
        type: "REQUEST_STATUS_CHANGED",
        title: `Request ${req.requestCode} rejected`,
        message: `${actor.facility!.name} rejected the request: ${trimmedReason}`,
        link: getRequesterNotificationLink(req.requesterRole, req.id),
      },
    });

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
  requireVerifiedFacilityForRequestAction(actor);

  return db.$transaction(async (tx) => {
    const lockedRequests = await tx.$queryRaw<LockedRequestRow[]>`
      SELECT r.id, r."requestCode", r."requesterId", u.role AS "requesterRole", r."facilityId", r."bloodGroup", r.component, r."unitsRequired", r.urgency, r.status
      FROM "BloodRequest" r
      JOIN "User" u ON u.id = r."requesterId"
      WHERE r.id = ${requestId}
      FOR UPDATE OF r
    `;

    const req = lockedRequests[0];
    if (!req) {
      throw new ServiceError("Blood request not found.", 404, "REQUEST_NOT_FOUND");
    }

    assertFacilityOwnership(actor, req.facilityId);
    validateRequestTransition(req.status, "FULFILLED");

    const reservedUnits = await tx.$queryRaw<LockedUnitRow[]>`
      SELECT id, "unitCode", "expiryDate"
      FROM "BloodUnit"
      WHERE "requestId" = ${req.id}
        AND "facilityId" = ${req.facilityId}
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
        message: `${req.unitsRequired} reserved unit(s) have been issued by ${actor.facility!.name}.`,
        link: getRequesterNotificationLink(req.requesterRole, req.id),
      },
    });

    return {
      request: updatedRequest,
      issuedUnits: reservedUnits,
    };
  }, TX_OPTIONS);
}
