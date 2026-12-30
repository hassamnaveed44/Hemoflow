import { z } from "zod";
import type { BloodComponent, BloodGroup, RequestStatus, Urgency } from "@prisma/client";
import {
  calculateDistanceKm,
  DEFAULT_SEARCH_RADIUS_KM,
  findPresetByCity,
} from "@/lib/config/locations";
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
 * Evaluates whether a facility at `challengerDistanceKm` can accept a request,
 * allowing a strictly closer facility to take over an ACCEPTED request before fulfilment.
 */
export function evaluateCloserFacilityClaim(
  currentStatus: RequestStatus,
  assignedDistanceKm: number | null,
  challengerDistanceKm: number
): "INITIAL_ACCEPT" | "CLOSER_OVERRIDE" {
  if (currentStatus === "PENDING") {
    return "INITIAL_ACCEPT";
  }
  if (currentStatus === "ACCEPTED") {
    if (
      assignedDistanceKm !== null &&
      challengerDistanceKm < assignedDistanceKm
    ) {
      return "CLOSER_OVERRIDE";
    }
    throw new ServiceError(
      `This request has already been accepted by a closer or equal-distance facility (${assignedDistanceKm ?? 0} km).`,
      409,
      "CLOSER_FACILITY_ALREADY_ACCEPTED"
    );
  }
  throw new ServiceError(
    `Cannot accept a request in ${currentStatus} status.`,
    409,
    "INVALID_REQUEST_TRANSITION"
  );
}

/**
 * Filters verified facilities within `radiusKm` and sorts nearest-first using Haversine distance.
 */
export function filterAndSortNearbyFacilities<
  T extends {
    id: string;
    city: string;
    latitude: number | null;
    longitude: number | null;
  },
>(
  origin: { latitude: number; longitude: number },
  facilities: readonly T[],
  radiusKm: number,
  excludeFacilityId?: string | null
): Array<T & { distanceKm: number }> {
  const matched: Array<T & { distanceKm: number }> = [];

  for (const fac of facilities) {
    if (excludeFacilityId && fac.id === excludeFacilityId) continue;

    let lat = fac.latitude;
    let lng = fac.longitude;
    if (lat === null || lng === null) {
      const preset = findPresetByCity(fac.city);
      if (preset) {
        lat = preset.latitude;
        lng = preset.longitude;
      }
    }
    if (lat === null || lng === null) continue;

    const distanceKm = calculateDistanceKm(
      origin.latitude,
      origin.longitude,
      lat,
      lng
    );

    if (distanceKm <= radiusKm) {
      matched.push({ ...fac, distanceKm });
    }
  }

  return matched.sort((a, b) => a.distanceKm - b.distanceKm);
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
  bloodGroup: z.enum(BLOOD_GROUPS as readonly [BloodGroup, ...BloodGroup[]]),
  component: z.enum(BLOOD_COMPONENTS),
  unitsRequired: z.coerce
    .number()
    .int("Units must be a whole number")
    .min(1, "At least 1 unit is required")
    .max(20, "Maximum 20 units per emergency request"),
  urgency: z.enum(URGENCY_LEVELS),
  searchRadiusKm: z.coerce
    .number()
    .int()
    .min(1, "Radius must be at least 1 km")
    .max(200, "Maximum search radius is 200 km")
    .default(DEFAULT_SEARCH_RADIUS_KM),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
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
