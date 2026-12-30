import { describe, expect, it } from "vitest";
import {
  facilityDecisionSchema,
  ServiceError,
  validateAccountStatusTransition,
  validateFacilityVerificationTransition,
} from "../lib/validators/admin";
import { registerAccountSchema } from "../lib/validators/registration";

describe("Registration & Facility Verification Rules", () => {
  it("blocks PLATFORM_ADMIN self-registration in public schema", () => {
    const parsed = registerAccountSchema.safeParse({
      role: "PLATFORM_ADMIN",
      name: "Unauthorized Admin",
    });
    expect(parsed.success).toBe(false);
  });

  it("requires facilityName, licenceNo, city, and address for facility admins", () => {
    const missingFacility = registerAccountSchema.safeParse({
      role: "HOSPITAL_ADMIN",
      name: "Bilal",
    });
    expect(missingFacility.success).toBe(false);

    const validFacility = registerAccountSchema.safeParse({
      role: "BLOOD_BANK_ADMIN",
      name: "Dr. Tariq",
      facilityName: "Horizon Blood Bank",
      licenceNo: "LIC-HBB-2026-010",
      city: "Gujrat",
      address: "GT Road, Gujrat",
      latitude: 32.5731,
      longitude: 74.075,
    });
    expect(validFacility.success).toBe(true);
  });

  it("accepts individual registration with location and optional bloodGroup", () => {
    const parsed = registerAccountSchema.safeParse({
      role: "INDIVIDUAL",
      name: "Ayesha Khan",
      bloodGroup: "O_NEGATIVE",
      city: "Gujrat",
      address: "Model Town, Gujrat",
      latitude: 32.578,
      longitude: 74.071,
    });
    expect(parsed.success).toBe(true);
  });

  it("requires a non-empty reason when rejecting a facility", () => {
    const missingReason = facilityDecisionSchema.safeParse({
      action: "REJECT",
      reason: " ",
    });
    expect(missingReason.success).toBe(false);

    const validReject = facilityDecisionSchema.safeParse({
      action: "REJECT",
      reason: "Invalid provincial licence number.",
    });
    expect(validReject.success).toBe(true);
  });

  it("allows PENDING -> VERIFIED or REJECTED, and blocks re-reviewing", () => {
    expect(
      validateFacilityVerificationTransition("PENDING", { action: "APPROVE" })
    ).toEqual({
      nextStatus: "VERIFIED",
      rejectionReason: null,
    });

    expect(
      validateFacilityVerificationTransition("PENDING", {
        action: "REJECT",
        reason: "Expired licence",
      })
    ).toEqual({
      nextStatus: "REJECTED",
      rejectionReason: "Expired licence",
    });

    expect(() =>
      validateFacilityVerificationTransition("VERIFIED", {
        action: "REJECT",
        reason: "Late reject",
      })
    ).toThrowError(ServiceError);
  });

  it("prevents self-suspension and redundant account status changes (BR-06)", () => {
    expect(() =>
      validateAccountStatusTransition("admin_1", "admin_1", "ACTIVE", "SUSPEND")
    ).toThrowError(/cannot suspend your own/i);

    expect(() =>
      validateAccountStatusTransition("admin_1", "user_2", "SUSPENDED", "SUSPEND")
    ).toThrowError(/already suspended/i);

    expect(
      validateAccountStatusTransition("admin_1", "user_2", "ACTIVE", "SUSPEND")
    ).toBe("SUSPENDED");

    expect(
      validateAccountStatusTransition("admin_1", "user_2", "SUSPENDED", "REACTIVATE")
    ).toBe("ACTIVE");
  });
});
