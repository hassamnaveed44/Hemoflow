import { describe, expect, it } from "vitest";
import { ServiceError } from "../lib/validators/admin";
import {
  createRequestSchema,
  rejectRequestSchema,
  selectFefoEligibleUnitIds,
  validateRequestTransition,
} from "../lib/validators/requests";

describe("Emergency Request & FEFO Rules", () => {
  it("validates createRequestSchema constraints (BR-17)", () => {
    expect(
      createRequestSchema.safeParse({
        facilityId: "fac_1",
        bloodGroup: "O_NEGATIVE",
        component: "PACKED_RED_CELLS",
        unitsRequired: 0,
        urgency: "CRITICAL",
      }).success
    ).toBe(false);

    expect(
      createRequestSchema.safeParse({
        facilityId: "fac_1",
        bloodGroup: "O_NEGATIVE",
        component: "PACKED_RED_CELLS",
        unitsRequired: 2,
        urgency: "CRITICAL",
      }).success
    ).toBe(true);
  });

  it("requires a non-empty reason when rejecting a request (BR-21)", () => {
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
