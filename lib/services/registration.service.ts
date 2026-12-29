import { FacilityType, Role } from "@prisma/client";
import { db } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";
import { ServiceError } from "@/lib/validators/admin";
import type { RegisterAccountInput } from "@/lib/validators/registration";

export interface RegisterFromClerkParams {
  clerkId: string;
  email: string;
  emailVerified: boolean;
  input: RegisterAccountInput;
}

/**
 * Registers a new Individual, Hospital Admin, or Blood Bank Admin from an
 * email-verified Clerk session. Facilities always start in PENDING status (BR-03).
 */
export async function registerAccount({
  clerkId,
  email,
  emailVerified,
  input,
}: RegisterFromClerkParams) {
  if (!emailVerified) {
    throw new ServiceError(
      "Your email must be verified before completing registration.",
      403,
      "EMAIL_UNVERIFIED"
    );
  }

  const normalizedEmail = email.toLowerCase();

  const existingUser = await db.user.findFirst({
    where: {
      OR: [{ clerkId }, { email: normalizedEmail }],
    },
    select: { id: true },
  });

  if (existingUser) {
    throw new ServiceError(
      "An account already exists for this user or email address.",
      409,
      "ACCOUNT_ALREADY_EXISTS"
    );
  }

  if (input.role !== "INDIVIDUAL") {
    const existingLicence = await db.facility.findUnique({
      where: { licenceNo: input.licenceNo },
      select: { id: true },
    });
    if (existingLicence) {
      throw new ServiceError(
        "A facility with this licence number is already registered.",
        409,
        "LICENCE_ALREADY_EXISTS"
      );
    }
  }

  return db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        clerkId,
        name: input.name,
        email: normalizedEmail,
        role: input.role as Role,
        status: "ACTIVE",
        emailVerified: true,
        city: input.city,
        address: input.address,
        latitude: input.latitude,
        longitude: input.longitude,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        city: true,
        latitude: true,
        longitude: true,
      },
    });

    await recordAuditLog(
      {
        userId: user.id,
        action: "USER_REGISTERED",
        entity: "User",
        entityId: user.id,
        details: { role: user.role, city: input.city },
      },
      tx
    );

    if (input.role === "INDIVIDUAL") {
      if (input.bloodGroup) {
        const donorProfile = await tx.donorProfile.create({
          data: {
            userId: user.id,
            bloodGroup: input.bloodGroup,
            city: input.city,
            address: input.address,
            latitude: input.latitude,
            longitude: input.longitude,
          },
        });
        await recordAuditLog(
          {
            userId: user.id,
            action: "DONOR_PROFILE_CREATED",
            entity: "DonorProfile",
            entityId: donorProfile.id,
            details: { bloodGroup: input.bloodGroup },
          },
          tx
        );
      }

      return { user, facility: null };
    }

    const facilityType: FacilityType =
      input.role === "BLOOD_BANK_ADMIN" ? "BLOOD_BANK" : "HOSPITAL";

    const facility = await tx.facility.create({
      data: {
        name: input.facilityName,
        type: facilityType,
        licenceNo: input.licenceNo,
        city: input.city,
        address: input.address,
        latitude: input.latitude,
        longitude: input.longitude,
        verificationStatus: "PENDING",
        adminId: user.id,
      },
      select: {
        id: true,
        name: true,
        type: true,
        licenceNo: true,
        city: true,
        address: true,
        verificationStatus: true,
      },
    });

    await recordAuditLog(
      {
        userId: user.id,
        action: "FACILITY_REGISTERED_PENDING",
        entity: "Facility",
        entityId: facility.id,
        details: {
          name: facility.name,
          type: facility.type,
          licenceNo: facility.licenceNo,
        },
      },
      tx
    );

    const platformAdmins = await tx.user.findMany({
      where: { role: "PLATFORM_ADMIN", status: "ACTIVE" },
      select: { id: true },
    });

    if (platformAdmins.length > 0) {
      await tx.notification.createMany({
        data: platformAdmins.map((admin) => ({
          userId: admin.id,
          type: "FACILITY_PENDING_VERIFICATION",
          title: "New facility awaiting verification",
          message: `${facility.name} (${facility.licenceNo}) registered and requires licence approval.`,
          link: "/admin/verification",
        })),
      });
    }

    return { user, facility };
  });
}
