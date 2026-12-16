import { z } from "zod";
import type { BloodComponent, BloodGroup, RequestStatus, Urgency } from "@prisma/client";
import { ServiceError } from "@/lib/validators/admin";
import { BLOOD_COMPONENTS } from "@/lib/validators/inventory";
import { BLOOD_GROUPS } from "@/lib/validators/registration";

export const URGENCY_LEVELS = [
  "CRITICAL",
  "URGENT",
  "STANDARD",
] as const satisfies readonly Urgency[];

/**
 * Allowed request workflow transitions (BR-19).
 */
export const REQUEST_ALLOWED_TRANSITIONS: Record<
  RequestStatus,
  readonly RequestStatus[]
> = {
  PENDING: ["ACCEPTED", "REJECTED"],
  ACCEPTED: ["FULFILLED"],
  REJECTED: [],
  FULFILLED: [],
};

/**
 * Validates request status transitions (BR-19).
 */
export function validateRequestTransition(
  currentStatus: RequestStatus,
  nextStatus: RequestStatus
): void {
  const allowed = REQUEST_ALLOWED_TRANSITIONS[currentStatus];
  if (!allowed.includes(nextStatus)) {
    throw new ServiceError(
      `Invalid request transition from ${currentStatus} to ${nextStatus} (BR-19).`,
      409,
      "INVALID_REQUEST_TRANSITION"
    );
  }
}

/**
 * Pure FEFO selector used in unit tests and preview calculations (BR-12, BR-13).
 * Filters to STORED, non-expired units matching group & component, then sorts earliest expiry first.
 */
export function selectFefoEligibleUnitIds<
  T extends {
    id: string;
    bloodGroup: BloodGroup;
    component: BloodComponent;
    status: string;
    expiryDate: Date;
  },
>(
  units: readonly T[],
  criteria: {
    bloodGroup: BloodGroup;
    component: BloodComponent;
    unitsRequired: number;
    now?: Date;
  }
): T[] {
  const now = criteria.now ?? new Date();
  return units
    .filter(
      (u) =>
        u.status === "STORED" &&
        u.bloodGroup === criteria.bloodGroup &&
        u.component === criteria.component &&
        u.expiryDate.getTime() > now.getTime()
    )
    .sort((a, b) => a.expiryDate.getTime() - b.expiryDate.getTime())
    .slice(0, criteria.unitsRequired);
}

export const createRequestSchema = z.object({
  facilityId: z.string().trim().min(1, "Target facility is required"),
  bloodGroup: z.enum(BLOOD_GROUPS as readonly [BloodGroup, ...BloodGroup[]]),
  component: z.enum(BLOOD_COMPONENTS),
  unitsRequired: z.coerce
    .number()
    .int("Units must be a whole number")
    .min(1, "At least 1 unit is required")
    .max(20, "Maximum 20 units per emergency request"),
  urgency: z.enum(URGENCY_LEVELS),
});

export type CreateRequestInput = z.infer<typeof createRequestSchema>;

export const rejectRequestSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(2, "A reason is required to reject or mark unavailable (BR-21)")
    .max(400),
});

export type RejectRequestInput = z.infer<typeof rejectRequestSchema>;
