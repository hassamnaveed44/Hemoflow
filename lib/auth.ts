import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect, unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import type { Role } from "@prisma/client";
import { db } from "./db";
import { recordAuditLog } from "./audit";
import {
  assertActorAccess,
  AuthError,
  type AccessCheckOptions,
  type AuthenticatedActor,
} from "./rbac";
import { ServiceError } from "./validators/admin";
import { getPortalPathForRole } from "./utils";

const SEED_CLERK_PREFIX = "seed_";

export type SessionResolution =
  | { state: "UNAUTHENTICATED" }
  | { state: "UNREGISTERED"; clerkId: string; email: string | null; emailVerified: boolean }
  | { state: "EMAIL_UNVERIFIED"; actor: AuthenticatedActor }
  | { state: "SUSPENDED"; actor: AuthenticatedActor }
  | { state: "ACTIVE"; actor: AuthenticatedActor };

const actorInclude = {
  facility: {
    select: {
      id: true,
      name: true,
      type: true,
      licenceNo: true,
      city: true,
      address: true,
      latitude: true,
      longitude: true,
      verificationStatus: true,
      rejectionReason: true,
    },
  },
} as const;

/**
 * Resolves the signed-in Clerk session into a Hemoflow database actor.
 * If a seeded demo account signs in with a matching verified Clerk email for the
 * first time, links its placeholder seed_ clerkId to the real Clerk userId.
 */
export async function resolveSession(): Promise<SessionResolution> {
  const { userId: clerkId } = await auth();
  if (!clerkId) {
    return { state: "UNAUTHENTICATED" };
  }

  let user = await db.user.findUnique({
    where: { clerkId },
    include: actorInclude,
  });

  if (!user) {
    const clerkProfile = await currentUser();
    const primaryEmailObj =
      clerkProfile?.emailAddresses.find(
        (e) => e.id === clerkProfile.primaryEmailAddressId
      ) ?? clerkProfile?.emailAddresses[0];

    const email = primaryEmailObj?.emailAddress.toLowerCase() ?? null;
    const clerkEmailVerified =
      primaryEmailObj?.verification?.status === "verified";

    if (email && clerkEmailVerified) {
      const seededUser = await db.user.findUnique({
        where: { email },
        include: actorInclude,
      });

      if (seededUser && seededUser.clerkId.startsWith(SEED_CLERK_PREFIX)) {
        user = await db.$transaction(async (tx) => {
          const updated = await tx.user.update({
            where: { id: seededUser.id },
            data: { clerkId, emailVerified: true },
            include: actorInclude,
          });
          await recordAuditLog(
            {
              userId: updated.id,
              action: "USER_CLERK_LINKED",
              entity: "User",
              entityId: updated.id,
              details: { email: updated.email },
            },
            tx
          );
          return updated;
        });
      }
    }

    if (!user) {
      return {
        state: "UNREGISTERED",
        clerkId,
        email,
        emailVerified: clerkEmailVerified,
      };
    }
  }

  const actor: AuthenticatedActor = {
    id: user.id,
    clerkId: user.clerkId,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    emailVerified: user.emailVerified,
    city: user.city,
    address: user.address,
    latitude: user.latitude,
    longitude: user.longitude,
    facility: user.facility,
  };

  if (!actor.emailVerified) {
    return { state: "EMAIL_UNVERIFIED", actor };
  }

  if (actor.status === "SUSPENDED") {
    return { state: "SUSPENDED", actor };
  }

  return { state: "ACTIVE", actor };
}

/**
 * Guards an API route handler, enforcing authentication, status, and optional role/facility verification.
 */
export async function requireApiActor(
  options: AccessCheckOptions = {}
): Promise<AuthenticatedActor> {
  const session = await resolveSession();
  if (session.state === "UNAUTHENTICATED") {
    throw new AuthError("Authentication required.", 401, "UNAUTHENTICATED");
  }
  if (session.state === "UNREGISTERED") {
    throw new AuthError(
      "Account onboarding is incomplete. Please register a Hemoflow profile.",
      403,
      "UNREGISTERED"
    );
  }
  return assertActorAccess(session.actor, options);
}

/**
 * Guards a Server Component portal page, redirecting unauthenticated, suspended, or wrong-role users.
 */
export async function requirePortalActor(
  allowedRoles: readonly Role[]
): Promise<AuthenticatedActor> {
  const session = await resolveSession();

  if (session.state === "UNAUTHENTICATED") {
    redirect("/sign-in");
  }
  if (session.state === "UNREGISTERED") {
    redirect("/sign-in?status=unregistered");
  }
  if (session.state === "EMAIL_UNVERIFIED") {
    redirect("/sign-in?status=unverified");
  }
  if (session.state === "SUSPENDED") {
    redirect("/sign-in?status=suspended");
  }

  if (!allowedRoles.includes(session.actor.role)) {
    redirect(getPortalPathForRole(session.actor.role));
  }

  return session.actor;
}

/**
 * Converts AuthError or unexpected errors into a consistent JSON API response.
 */
export function handleApiError(error: unknown) {
  unstable_rethrow(error);
  if (error instanceof AuthError || error instanceof ServiceError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.statusCode }
    );
  }
  console.error("Unhandled API error:", error);
  return NextResponse.json(
    { error: "Internal server error" },
    { status: 500 }
  );
}
