import { z } from "zod";
import type { AccountStatus, VerificationStatus } from "@prisma/client";

export const facilityDecisionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("APPROVE"),
  }),
  z.object({
    action: z.literal("REJECT"),
    reason: z
      .string()
      .trim()
      .min(3, "A rejection reason of at least 3 characters is required")
      .max(500),
  }),
]);

export type FacilityDecisionInput = z.infer<typeof facilityDecisionSchema>;

export const accountStatusUpdateSchema = z.object({
  userId: z.string().trim().min(1, "User ID is required"),
  action: z.enum(["SUSPEND", "REACTIVATE"]),
  reason: z.string().trim().max(300).optional(),
});

export type AccountStatusUpdateInput = z.infer<typeof accountStatusUpdateSchema>;

export class ServiceError extends Error {
  readonly statusCode: 400 | 403 | 404 | 409 | 422;
  readonly code: string;

  constructor(
    message: string,
    statusCode: 400 | 403 | 404 | 409 | 422,
    code: string
  ) {
    super(message);
    this.name = "ServiceError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Validates whether a facility can transition from its current status.
 */
export function validateFacilityVerificationTransition(
  currentStatus: VerificationStatus,
  decision: FacilityDecisionInput
): { nextStatus: VerificationStatus; rejectionReason: string | null } {
  if (currentStatus !== "PENDING") {
    throw new ServiceError(
      `Facility has already been ${currentStatus.toLowerCase()} and cannot be reviewed again.`,
      409,
      "FACILITY_ALREADY_REVIEWED"
    );
  }

  if (decision.action === "APPROVE") {
    return { nextStatus: "VERIFIED", rejectionReason: null };
  }

  return {
    nextStatus: "REJECTED",
    rejectionReason: decision.reason.trim(),
  };
}

/**
 * Validates account suspend/reactivate transitions and blocks self-suspension.
 */
export function validateAccountStatusTransition(
  actorUserId: string,
  targetUserId: string,
  currentStatus: AccountStatus,
  action: "SUSPEND" | "REACTIVATE"
): AccountStatus {
  if (actorUserId === targetUserId && action === "SUSPEND") {
    throw new ServiceError(
      "You cannot suspend your own administrator account.",
      400,
      "CANNOT_SELF_SUSPEND"
    );
  }

  const nextStatus: AccountStatus =
    action === "SUSPEND" ? "SUSPENDED" : "ACTIVE";

  if (currentStatus === nextStatus) {
    throw new ServiceError(
      `Account is already ${nextStatus.toLowerCase()}.`,
      409,
      "ACCOUNT_STATUS_UNCHANGED"
    );
  }

  return nextStatus;
}
