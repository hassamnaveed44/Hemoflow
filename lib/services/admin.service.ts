import type { VerificationStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";
import type { AuthenticatedActor } from "@/lib/rbac";
import {
  ServiceError,
  validateAccountStatusTransition,
  validateFacilityVerificationTransition,
  type AccountStatusUpdateInput,
  type FacilityDecisionInput,
} from "@/lib/validators/admin";

/**
 * Lists facilities for Platform Admin verification oversight.
 */
export async function listFacilitiesForAdmin(status?: VerificationStatus) {
  return db.facility.findMany({
    where: status ? { verificationStatus: status } : undefined,
    orderBy: [{ verificationStatus: "asc" }, { createdAt: "desc" }],
    include: {
      admin: {
        select: {
          id: true,
          name: true,
          email: true,
          status: true,
        },
      },
    },
  });
}

/**
 * Approves or rejects a PENDING facility inside a transaction with audit & notification.
 */
export async function decideFacilityVerification(
  actor: AuthenticatedActor,
  facilityId: string,
  decision: FacilityDecisionInput
) {
  const existing = await db.facility.findUnique({
    where: { id: facilityId },
    select: {
      id: true,
      name: true,
      licenceNo: true,
      verificationStatus: true,
      adminId: true,
    },
  });

  if (!existing) {
    throw new ServiceError("Facility not found.", 404, "FACILITY_NOT_FOUND");
  }

  const { nextStatus, rejectionReason } =
    validateFacilityVerificationTransition(
      existing.verificationStatus,
      decision
    );

  return db.$transaction(async (tx) => {
    const updated = await tx.facility.update({
      where: { id: facilityId },
      data: {
        verificationStatus: nextStatus,
        rejectionReason,
      },
      include: {
        admin: {
          select: { id: true, name: true, email: true, status: true },
        },
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        action:
          nextStatus === "VERIFIED" ? "FACILITY_APPROVED" : "FACILITY_REJECTED",
        entity: "Facility",
        entityId: updated.id,
        details: {
          name: updated.name,
          licenceNo: updated.licenceNo,
          rejectionReason,
        },
      },
      tx
    );

    await tx.notification.create({
      data: {
        userId: updated.adminId,
        type: "FACILITY_VERIFICATION_DECIDED",
        title:
          nextStatus === "VERIFIED"
            ? "Facility verification approved"
            : "Facility verification rejected",
        message:
          nextStatus === "VERIFIED"
            ? `${updated.name} has been verified and can now manage inventory and requests.`
            : `${updated.name} verification was rejected: ${rejectionReason}`,
        link: "/facility",
      },
    });

    return updated;
  });
}

/**
 * Lists all platform accounts with facility summary for Platform Admin governance.
 */
export async function listAccountsForAdmin() {
  return db.user.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      emailVerified: true,
      createdAt: true,
      facility: {
        select: {
          id: true,
          name: true,
          type: true,
          verificationStatus: true,
        },
      },
    },
  });
}

/**
 * Suspends or reactivates a user account with append-only audit trail (BR-06).
 */
export async function updateAccountStatus(
  actor: AuthenticatedActor,
  input: AccountStatusUpdateInput
) {
  const target = await db.user.findUnique({
    where: { id: input.userId },
    select: { id: true, name: true, email: true, role: true, status: true },
  });

  if (!target) {
    throw new ServiceError("Account not found.", 404, "USER_NOT_FOUND");
  }

  const nextStatus = validateAccountStatusTransition(
    actor.id,
    target.id,
    target.status,
    input.action
  );

  return db.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: target.id },
      data: { status: nextStatus },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        emailVerified: true,
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        action:
          nextStatus === "SUSPENDED" ? "USER_SUSPENDED" : "USER_REACTIVATED",
        entity: "User",
        entityId: updated.id,
        details: {
          targetEmail: updated.email,
          reason: input.reason ?? null,
        },
      },
      tx
    );

    return updated;
  });
}

/**
 * Queries the append-only AuditLog with optional entity/action filters.
 */
export async function listAuditLogsForAdmin(filters: {
  entity?: string;
  action?: string;
  limit?: number;
}) {
  const take = Math.min(Math.max(filters.limit ?? 50, 1), 100);
  return db.auditLog.findMany({
    where: {
      ...(filters.entity ? { entity: filters.entity } : {}),
      ...(filters.action
        ? { action: { contains: filters.action, mode: "insensitive" } }
        : {}),
    },
    orderBy: { timestamp: "desc" },
    take,
    include: {
      user: { select: { name: true, email: true, role: true } },
    },
  });
}
