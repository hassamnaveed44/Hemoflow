import { describe, expect, it } from "vitest";
import { calculateDistanceKm } from "../lib/config/locations";
import { ServiceError } from "../lib/validators/admin";
import {
  createRequestSchema,
  evaluateCloserFacilityClaim,
  filterAndSortNearbyFacilities,
  rejectRequestSchema,
  selectFefoEligibleUnitIds,
  validateRequestTransition,
} from "../lib/validators/requests";

describe("Emergency Broadcast Request, Distance & FEFO Rules", () => {
  it("validates createRequestSchema constraints for broadcast requests", () => {
    expect(
      createRequestSchema.safeParse({
        bloodGroup: "O_NEGATIVE",
        component: "PACKED_RED_CELLS",
        unitsRequired: 0,
        urgency: "CRITICAL",
        searchRadiusKm: 50,
      }).success
    ).toBe(false);

    const parsed = createRequestSchema.safeParse({
      bloodGroup: "O_NEGATIVE",
      component: "PACKED_RED_CELLS",
      unitsRequired: 2,
      urgency: "CRITICAL",
      searchRadiusKm: 25,
    });
    expect(parsed.success).toBe(true);
  });

  it("requires a non-empty reason when declining a request (BR-21)", () => {
    expect(rejectRequestSchema.safeParse({ reason: " " }).success).toBe(false);
    expect(
      rejectRequestSchema.safeParse({ reason: "unavailable" }).success
    ).toBe(true);
  });

  it("enforces request status state machine transitions (BR-19)", () => {
    expect(() =>
      validateRequestTransition("PENDING", "ACCEPTED")
    ).not.toThrow();
    expect(() =>
      validateRequestTransition("PENDING", "REJECTED")
    ).not.toThrow();
    expect(() =>
      validateRequestTransition("ACCEPTED", "FULFILLED")
    ).not.toThrow();

    expect(() =>
      validateRequestTransition("PENDING", "FULFILLED")
    ).toThrowError(ServiceError);
    expect(() =>
      validateRequestTransition("REJECTED", "ACCEPTED")
    ).toThrowError(ServiceError);
    expect(() =>
      validateRequestTransition("FULFILLED", "REJECTED")
    ).toThrowError(ServiceError);
  });

  it("computes Haversine distance, filters by radius, excludes own facility, and sorts nearest-first", () => {
    const origin = { latitude: 32.578, longitude: 74.071 }; // Gujrat Model Town
    const dZero = calculateDistanceKm(
      origin.latitude,
      origin.longitude,
      origin.latitude,
      origin.longitude
    );
    expect(dZero).toBe(0);

    const facilities = [
      { id: "self", city: "Gujrat", latitude: 32.578, longitude: 74.071 },
      { id: "far_lahore", city: "Lahore", latitude: 31.5204, longitude: 74.3587 },
      { id: "near_alshifa", city: "Gujrat", latitude: 32.5812, longitude: 74.0825 },
      { id: "nearest_gch", city: "Gujrat", latitude: 32.5731, longitude: 74.075 },
    ];

    const nearby50 = filterAndSortNearbyFacilities(origin, facilities, 50, "self");
    expect(nearby50.map((f) => f.id)).toEqual(["nearest_gch", "near_alshifa"]);
    expect(nearby50[0].distanceKm).toBeLessThan(nearby50[1].distanceKm);
  });

  it("prioritizes strictly closer facility when request is already ACCEPTED", () => {
    expect(evaluateCloserFacilityClaim("PENDING", null, 12)).toBe(
      "INITIAL_ACCEPT"
    );
    expect(evaluateCloserFacilityClaim("ACCEPTED", 12, 3)).toBe(
      "CLOSER_OVERRIDE"
    );

    expect(() =>
      evaluateCloserFacilityClaim("ACCEPTED", 3, 12)
    ).toThrowError(/closer or equal-distance/i);
    expect(() =>
      evaluateCloserFacilityClaim("ACCEPTED", 5, 5)
    ).toThrowError(/closer or equal-distance/i);
    expect(() =>
      evaluateCloserFacilityClaim("FULFILLED", 3, 1)
    ).toThrowError(ServiceError);
  });

  it("selects earliest-expiring STORED non-expired units first (FEFO · BR-12, BR-13)", () => {
    const now = new Date("2026-12-16T00:00:00.000Z");
    const units = [
      {
        id: "u_expired",
        bloodGroup: "O_NEGATIVE" as const,
        component: "PACKED_RED_CELLS" as const,
        status: "STORED",
        expiryDate: new Date("2026-12-15T00:00:00.000Z"),
      },
      {
        id: "u_late",
        bloodGroup: "O_NEGATIVE" as const,
        component: "PACKED_RED_CELLS" as const,
        status: "STORED",
        expiryDate: new Date("2027-01-10T00:00:00.000Z"),
      },
      {
        id: "u_reserved",
        bloodGroup: "O_NEGATIVE" as const,
        component: "PACKED_RED_CELLS" as const,
        status: "RESERVED",
        expiryDate: new Date("2026-12-18T00:00:00.000Z"),
      },
      {
        id: "u_earliest",
        bloodGroup: "O_NEGATIVE" as const,
        component: "PACKED_RED_CELLS" as const,
        status: "STORED",
        expiryDate: new Date("2026-12-19T00:00:00.000Z"),
      },
      {
        id: "u_middle",
        bloodGroup: "O_NEGATIVE" as const,
        component: "PACKED_RED_CELLS" as const,
        status: "STORED",
        expiryDate: new Date("2026-12-25T00:00:00.000Z"),
      },
    ];

    const selected = selectFefoEligibleUnitIds(units, {
      bloodGroup: "O_NEGATIVE",
      component: "PACKED_RED_CELLS",
      unitsRequired: 2,
      now,
    });

    expect(selected.map((u) => u.id)).toEqual(["u_earliest", "u_middle"]);
  });
});
