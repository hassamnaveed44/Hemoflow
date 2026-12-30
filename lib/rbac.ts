import type {
  AccountStatus,
  FacilityType,
  Role,
  VerificationStatus,
} from "@prisma/client";

export interface ActorFacility {
  id: string;
  name: string;
  type: FacilityType;
  licenceNo: string;
  city: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
}

export interface AuthenticatedActor {
  id: string;
  clerkId: string;
  name: string;
  email: string;
  role: Role;
  status: AccountStatus;
  emailVerified: boolean;
  city: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  facility: ActorFacility | null;
}

export type AuthErrorCode =
  | "UNAUTHENTICATED"
  | "UNREGISTERED"
  | "EMAIL_UNVERIFIED"
  | "ACCOUNT_SUSPENDED"
  | "FORBIDDEN_ROLE"
  | "FACILITY_NOT_VERIFIED"
  | "FORBIDDEN_OWNERSHIP";

export class AuthError extends Error {
  readonly statusCode: 401 | 403;
  readonly code: AuthErrorCode;

  constructor(message: string, statusCode: 401 | 403, code: AuthErrorCode) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface AccessCheckOptions {
  allowedRoles?: readonly Role[];
  requireVerifiedFacility?: boolean;
}

/**
 * Pure server-side RBAC and account status guard (BR-01, BR-02, BR-03, BR-06, BR-07).
 */
export function assertActorAccess(
  actor: AuthenticatedActor | null,
  options: AccessCheckOptions = {}
): AuthenticatedActor {
  if (!actor) {
    throw new AuthError("Authentication required.", 401, "UNAUTHENTICATED");
  }

  if (!actor.emailVerified) {
    throw new AuthError(
      "Email verification is required before using this account.",
      403,
      "EMAIL_UNVERIFIED"
    );
  }

  if (actor.status === "SUSPENDED") {
    throw new AuthError(
      "This account has been suspended. Contact a platform administrator.",
      403,
      "ACCOUNT_SUSPENDED"
    );
  }

  if (
    options.allowedRoles &&
    options.allowedRoles.length > 0 &&
    !options.allowedRoles.includes(actor.role)
  ) {
    throw new AuthError(
      "You do not have permission to access this resource.",
      403,
      "FORBIDDEN_ROLE"
    );
  }

  if (options.requireVerifiedFacility) {
    if (!actor.facility) {
      throw new AuthError(
        "No facility is linked to this administrator account.",
        403,
        "FORBIDDEN_OWNERSHIP"
      );
    }
    if (actor.facility.verificationStatus !== "VERIFIED") {
      throw new AuthError(
        "Your facility is pending verification and cannot perform operational actions yet.",
        403,
        "FACILITY_NOT_VERIFIED"
      );
    }
  }

  return actor;
}

/**
 * Verifies that the authenticated facility administrator owns the target facility (BR-04, BR-07).
 */
export function assertFacilityOwnership(
  actor: AuthenticatedActor,
  targetFacilityId: string
): void {
  if (!actor.facility || actor.facility.id !== targetFacilityId) {
    throw new AuthError(
      "Facility administrators may only access their own facility.",
      403,
      "FORBIDDEN_OWNERSHIP"
    );
  }
}

export const FACILITY_ADMIN_ROLES: readonly Role[] = [
  "HOSPITAL_ADMIN",
  "BLOOD_BANK_ADMIN",
];
