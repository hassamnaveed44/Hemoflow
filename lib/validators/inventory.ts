import { z } from "zod";
import type { BloodComponent, BloodGroup, UnitStatus } from "@prisma/client";
import { computeDefaultExpiryDate } from "@/lib/config/clinical";
import { ServiceError } from "@/lib/validators/admin";
import { BLOOD_GROUPS } from "@/lib/validators/registration";

export const BLOOD_COMPONENTS = [
  "WHOLE_BLOOD",
  "PACKED_RED_CELLS",
  "FRESH_FROZEN_PLASMA",
  "PLATELETS",
] as const satisfies readonly BloodComponent[];

export const UNIT_STATUSES = [
  "COLLECTED",
  "STORED",
  "RESERVED",
  "ISSUED",
  "USED",
  "EXPIRED",
  "DISCARDED",
] as const satisfies readonly UnitStatus[];

/**
 * Full Release 1 unit state machine transitions (BR-10).
 */
export const UNIT_ALLOWED_TRANSITIONS: Record<UnitStatus, readonly UnitStatus[]> = {
  COLLECTED: ["STORED"],
  STORED: ["RESERVED", "EXPIRED", "DISCARDED"],
  RESERVED: ["STORED", "ISSUED", "EXPIRED"],
  ISSUED: ["USED"],
  USED: [],
  EXPIRED: ["DISCARDED"],
  DISCARDED: [],
};

/**
 * Transitions allowed directly from the manual inventory endpoint (RESERVED/ISSUED
 * are strictly controlled by transactional request acceptance/fulfilment).
 */
export const MANUAL_UNIT_TRANSITIONS: Record<UnitStatus, readonly UnitStatus[]> = {
  COLLECTED: ["STORED"],
  STORED: ["EXPIRED", "DISCARDED"],
  RESERVED: ["EXPIRED"],
  ISSUED: ["USED"],
  USED: [],
  EXPIRED: ["DISCARDED"],
  DISCARDED: [],
};

/**
 * Validates unit lifecycle state transitions (BR-10).
 */
export function validateUnitTransition(
  currentStatus: UnitStatus,
  nextStatus: UnitStatus,
  options: { allowRequestManaged?: boolean } = {}
): void {
  const allowedByDomain = UNIT_ALLOWED_TRANSITIONS[currentStatus];
  if (!allowedByDomain.includes(nextStatus)) {
    throw new ServiceError(
      `Invalid unit status transition from ${currentStatus} to ${nextStatus} (BR-10).`,
      409,
      "INVALID_UNIT_TRANSITION"
    );
  }

  if (!options.allowRequestManaged) {
    const allowedManually = MANUAL_UNIT_TRANSITIONS[currentStatus];
    if (!allowedManually.includes(nextStatus)) {
      throw new ServiceError(
        `Transition from ${currentStatus} to ${nextStatus} can only occur through request reservation/fulfilment.`,
        409,
        "REQUEST_MANAGED_TRANSITION"
      );
    }
  }
}

export const createUnitSchema = z
  .object({
    unitCode: z
      .string()
      .trim()
      .min(3, "Unit code must be at least 3 characters")
      .max(40)
      .optional(),
    bloodGroup: z.enum(BLOOD_GROUPS as readonly [BloodGroup, ...BloodGroup[]]),
    component: z.enum(BLOOD_COMPONENTS),
    collectionDate: z.coerce.date(),
    expiryDate: z.coerce.date().optional(),
    status: z.enum(["COLLECTED", "STORED"]).default("STORED"),
  })
  .superRefine((data, ctx) => {
    const resolvedExpiry =
      data.expiryDate ??
      computeDefaultExpiryDate(data.component, data.collectionDate);

    if (resolvedExpiry.getTime() <= data.collectionDate.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["expiryDate"],
        message: "Expiry date must be strictly after collection date (BR-08).",
      });
    }
  });

export type CreateUnitInput = z.infer<typeof createUnitSchema>;

export const updateUnitStatusSchema = z.object({
  status: z.enum(UNIT_STATUSES),
  reason: z.string().trim().max(300).optional(),
});

export type UpdateUnitStatusInput = z.infer<typeof updateUnitStatusSchema>;
