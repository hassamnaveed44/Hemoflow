import { describe, expect, it } from "vitest";
import {
  assertActorAccess,
  assertFacilityOwnership,
  AuthError,
  FACILITY_ADMIN_ROLES,
  type AuthenticatedActor,
} from "../lib/rbac";
import { getPortalPathForRole } from "../lib/utils";

function makeActor(overrides: Partial<AuthenticatedActor> = {}): AuthenticatedActor {
  return {
    id: "user_1",
    clerkId: "clerk_1",
    name: "Test User",
    email: "test@hemoflow.demo",
    role: "INDIVIDUAL",
    status: "ACTIVE",
    emailVerified: true,
    city: "Gujrat",
    address: "Model Town",
    latitude: 32.578,
    longitude: 74.071,
    facility: null,
    ...overrides,
  };
}

describe("Server-side RBAC and Account Guards", () => {
  it("rejects unauthenticated callers with 401", () => {
    expect(() => assertActorAccess(null)).toThrowError(AuthError);
    try {
      assertActorAccess(null);
    } catch (err) {
      expect(err).toBeInstanceOf(AuthError);
      expect((err as AuthError).statusCode).toBe(401);
      expect((err as AuthError).code).toBe("UNAUTHENTICATED");
    }
  });

  it("blocks unverified email accounts (BR-02)", () => {
    const actor = makeActor({ emailVerified: false });
    expect(() => assertActorAccess(actor)).toThrowError(/Email verification/);
  });

  it("blocks suspended accounts even with valid role (BR-06)", () => {
    const actor = makeActor({ role: "PLATFORM_ADMIN", status: "SUSPENDED" });
    try {
      assertActorAccess(actor, { allowedRoles: ["PLATFORM_ADMIN"] });
      expect.fail("Expected AuthError");
    } catch (err) {
      expect((err as AuthError).statusCode).toBe(403);
      expect((err as AuthError).code).toBe("ACCOUNT_SUSPENDED");
    }
  });

  it("blocks individual from facility admin routes (BR-07)", () => {
    const individual = makeActor({ role: "INDIVIDUAL" });
    expect(() =>
      assertActorAccess(individual, { allowedRoles: FACILITY_ADMIN_ROLES })
    ).toThrowError(/permission/);
  });

  it("blocks pending facility from operational actions when requireVerifiedFacility is true (BR-03)", () => {
    const pendingFacilityAdmin = makeActor({
      role: "HOSPITAL_ADMIN",
      facility: {
        id: "fac_pending",
        name: "City Medical Centre",
        type: "HOSPITAL",
        licenceNo: "LIC-CMC-003",
        city: "Gujrat",
        address: "GT Road",
        latitude: 32.565,
        longitude: 74.069,
        verificationStatus: "PENDING",
        rejectionReason: null,
      },
    });

    try {
      assertActorAccess(pendingFacilityAdmin, {
        allowedRoles: FACILITY_ADMIN_ROLES,
        requireVerifiedFacility: true,
      });
      expect.fail("Expected AuthError");
    } catch (err) {
      expect((err as AuthError).code).toBe("FACILITY_NOT_VERIFIED");
    }
  });

  it("allows verified facility admin and blocks cross-facility access (BR-04, BR-07)", () => {
    const verifiedHospitalAdmin = makeActor({
      role: "HOSPITAL_ADMIN",
      facility: {
        id: "fac_a",
        name: "Gujrat City Hospital",
        type: "HOSPITAL",
        licenceNo: "LIC-GCH-001",
        city: "Gujrat",
        address: "Bhimber Road",
        latitude: 32.5731,
        longitude: 74.075,
        verificationStatus: "VERIFIED",
        rejectionReason: null,
      },
    });

    expect(() =>
      assertActorAccess(verifiedHospitalAdmin, {
        allowedRoles: FACILITY_ADMIN_ROLES,
        requireVerifiedFacility: true,
      })
    ).not.toThrow();

    expect(() => assertFacilityOwnership(verifiedHospitalAdmin, "fac_a")).not.toThrow();
    expect(() => assertFacilityOwnership(verifiedHospitalAdmin, "fac_b")).toThrowError(
      /own facility/
    );
  });

  it("maps all 4 roles to their designated portals", () => {
    expect(getPortalPathForRole("INDIVIDUAL")).toBe("/donor");
    expect(getPortalPathForRole("HOSPITAL_ADMIN")).toBe("/facility");
    expect(getPortalPathForRole("BLOOD_BANK_ADMIN")).toBe("/facility");
    expect(getPortalPathForRole("PLATFORM_ADMIN")).toBe("/admin");
  });
});
