import { db } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";
import { assertActorAccess, type AuthenticatedActor } from "@/lib/rbac";
import { ServiceError } from "@/lib/validators/admin";
import {
  evaluateDonorEligibility,
  type DonorProfileInput,
} from "@/lib/validators/donor";

function requireIndividualActor(actor: AuthenticatedActor) {
  return assertActorAccess(actor, { allowedRoles: ["INDIVIDUAL"] });
}

/**
 * Fetches the authenticated individual's donor profile, consent state, donation history, and eligibility check.
 */
export async function getDonorProfileForActor(actor: AuthenticatedActor) {
  requireIndividualActor(actor);

  const profile = await db.donorProfile.findUnique({
    where: { userId: actor.id },
    include: {
      consents: {
        orderBy: { grantedAt: "desc" },
        take: 10,
      },
      donations: {
        orderBy: { donatedOn: "desc" },
        take: 10,
        include: {
          facility: { select: { name: true, city: true } },
        },
      },
    },
  });

  const activeConsent =
    profile?.consents.find((c) => c.withdrawnAt === null) ?? null;

  return {
    user: {
      id: actor.id,
      name: actor.name,
      email: actor.email,
    },
    profile,
    activeConsent,
    consentHistory: profile?.consents ?? [],
    donations: profile?.donations ?? [],
    eligibility: evaluateDonorEligibility(profile),
  };
}

/**
 * Creates or updates the authenticated individual's donor profile with audit trail.
 */
export async function upsertDonorProfileForActor(
  actor: AuthenticatedActor,
  input: DonorProfileInput
) {
  requireIndividualActor(actor);

  const existing = await db.donorProfile.findUnique({
    where: { userId: actor.id },
    select: { id: true },
  });

  const saved = await db.$transaction(async (tx) => {
    const profile = await tx.donorProfile.upsert({
      where: { userId: actor.id },
      create: {
        userId: actor.id,
        bloodGroup: input.bloodGroup,
        weightKg: input.weightKg,
        dateOfBirth: input.dateOfBirth,
        lastDonationDate: input.lastDonationDate,
        city: input.city?.trim() || null,
        address: input.address?.trim() || null,
        latitude: input.latitude,
        longitude: input.longitude,
      },
      update: {
        bloodGroup: input.bloodGroup,
        weightKg: input.weightKg,
        dateOfBirth: input.dateOfBirth,
        lastDonationDate: input.lastDonationDate,
        city: input.city?.trim() || null,
        address: input.address?.trim() || null,
        latitude: input.latitude,
        longitude: input.longitude,
      },
    });

    await tx.user.update({
      where: { id: actor.id },
      data: {
        ...(input.city?.trim() ? { city: input.city.trim() } : {}),
        ...(input.address?.trim() ? { address: input.address.trim() } : {}),
        ...(input.latitude !== null && input.longitude !== null
          ? { latitude: input.latitude, longitude: input.longitude }
          : {}),
      },
    });

    await recordAuditLog(
      {
        userId: actor.id,
        action: existing ? "DONOR_PROFILE_UPDATED" : "DONOR_PROFILE_CREATED",
        entity: "DonorProfile",
        entityId: profile.id,
        details: {
          bloodGroup: profile.bloodGroup,
          weightKg: profile.weightKg,
        },
      },
      tx
    );

    return profile;
  });

  return {
    profile: saved,
    eligibility: evaluateDonorEligibility(saved),
  };
}

/**
 * Grants or immediately withdraws donor contact consent (BR-25).
 */
export async function toggleDonorConsent(
  actor: AuthenticatedActor,
  action: "GRANT" | "WITHDRAW"
) {
  requireIndividualActor(actor);

  const profile = await db.donorProfile.findUnique({
    where: { userId: actor.id },
    select: { id: true },
  });

  if (!profile) {
    throw new ServiceError(
      "Save your donor profile (blood group) before managing contact consent.",
      400,
      "DONOR_PROFILE_REQUIRED"
    );
  }

  return db.$transaction(async (tx) => {
    if (action === "GRANT") {
      const existingActive = await tx.consentRecord.findFirst({
        where: { donorId: profile.id, withdrawnAt: null },
      });

      if (existingActive) {
        return { activeConsent: existingActive, hasActiveConsent: true };
      }

      const created = await tx.consentRecord.create({
        data: { donorId: profile.id },
      });

      await recordAuditLog(
        {
          userId: actor.id,
          action: "DONOR_CONSENT_GRANTED",
          entity: "ConsentRecord",
          entityId: created.id,
          details: { donorId: profile.id },
        },
        tx
      );

      return { activeConsent: created, hasActiveConsent: true };
    }

    const now = new Date();
    const activeRecords = await tx.consentRecord.findMany({
      where: { donorId: profile.id, withdrawnAt: null },
      select: { id: true },
    });

    if (activeRecords.length > 0) {
      await tx.consentRecord.updateMany({
        where: { donorId: profile.id, withdrawnAt: null },
        data: { withdrawnAt: now },
      });

      await recordAuditLog(
        {
          userId: actor.id,
          action: "DONOR_CONSENT_WITHDRAWN",
          entity: "ConsentRecord",
          entityId: activeRecords[0].id,
          details: {
            donorId: profile.id,
            withdrawnCount: activeRecords.length,
          },
        },
        tx
      );
    }

    return { activeConsent: null, hasActiveConsent: false };
  });
}
