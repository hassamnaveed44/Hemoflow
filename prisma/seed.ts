import {
  PrismaClient,
  Role,
  AccountStatus,
  FacilityType,
  VerificationStatus,
  BloodGroup,
  BloodComponent,
  UnitStatus,
  Urgency,
  RequestStatus,
} from "@prisma/client";

const prisma = new PrismaClient();

async function cleanupLegacyDemoEmails() {
  const legacyUsers = await prisma.user.findMany({
    where: { email: { endsWith: "@hemoflow.demo" } },
    select: { id: true },
  });

  if (legacyUsers.length === 0) return;

  const legacyIds = legacyUsers.map((u) => u.id);

  await prisma.auditLog.deleteMany({ where: { userId: { in: legacyIds } } });
  await prisma.notification.deleteMany({ where: { userId: { in: legacyIds } } });
  await prisma.bloodUnit.deleteMany({
    where: { facility: { adminId: { in: legacyIds } } },
  });
  await prisma.bloodRequest.deleteMany({
    where: {
      OR: [
        { requesterId: { in: legacyIds } },
        { facility: { adminId: { in: legacyIds } } },
      ],
    },
  });
  await prisma.consentRecord.deleteMany({
    where: { donor: { userId: { in: legacyIds } } },
  });
  await prisma.donationRecord.deleteMany({
    where: { donor: { userId: { in: legacyIds } } },
  });
  await prisma.donorProfile.deleteMany({ where: { userId: { in: legacyIds } } });
  await prisma.facility.deleteMany({ where: { adminId: { in: legacyIds } } });
  await prisma.user.deleteMany({ where: { id: { in: legacyIds } } });
}

async function main() {
  console.log("Seeding Hemoflow Release 1 accounts...");

  await cleanupLegacyDemoEmails();

  // 1. Platform Administrator
  const platformAdmin = await prisma.user.upsert({
    where: { email: "hassamnaveed44@gmail.com" },
    update: {
      name: "M. Hassam Naveed (Platform Admin)",
      role: Role.PLATFORM_ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
    },
    create: {
      clerkId: "seed_platform_admin",
      name: "M. Hassam Naveed (Platform Admin)",
      email: "hassamnaveed44@gmail.com",
      role: Role.PLATFORM_ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
    },
  });

  // 2. Hospital Admin (Verified Facility: Gujrat City Hospital)
  const hospitalAdmin = await prisma.user.upsert({
    where: { email: "threadhassam66@gmail.com" },
    update: {
      name: "Gujrat City Hospital Admin",
      role: Role.HOSPITAL_ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      city: "Gujrat",
      address: "Bhimber Road, Gujrat (Demo Data)",
      latitude: 32.5731,
      longitude: 74.075,
    },
    create: {
      clerkId: "seed_hospital_verified",
      name: "Gujrat City Hospital Admin",
      email: "threadhassam66@gmail.com",
      role: Role.HOSPITAL_ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      city: "Gujrat",
      address: "Bhimber Road, Gujrat (Demo Data)",
      latitude: 32.5731,
      longitude: 74.075,
    },
  });

  const gujratHospital = await prisma.facility.upsert({
    where: { licenceNo: "LIC-GCH-2026-001" },
    update: {
      name: "Gujrat City Hospital",
      type: FacilityType.HOSPITAL,
      city: "Gujrat",
      address: "Bhimber Road, Gujrat (Demo Data)",
      latitude: 32.5731,
      longitude: 74.075,
      verificationStatus: VerificationStatus.VERIFIED,
      adminId: hospitalAdmin.id,
    },
    create: {
      name: "Gujrat City Hospital",
      type: FacilityType.HOSPITAL,
      licenceNo: "LIC-GCH-2026-001",
      city: "Gujrat",
      address: "Bhimber Road, Gujrat (Demo Data)",
      latitude: 32.5731,
      longitude: 74.075,
      verificationStatus: VerificationStatus.VERIFIED,
      adminId: hospitalAdmin.id,
    },
  });

  // 3. Blood Bank Admin (Verified Facility: Al-Shifa Blood Bank)
  const bloodBankAdmin = await prisma.user.upsert({
    where: { email: "hassamkhawaja44@gmail.com" },
    update: {
      name: "Al-Shifa Blood Bank Admin",
      role: Role.BLOOD_BANK_ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      city: "Gujrat",
      address: "Circular Road, Gujrat (Demo Data)",
      latitude: 32.5812,
      longitude: 74.0825,
    },
    create: {
      clerkId: "seed_bloodbank_verified",
      name: "Al-Shifa Blood Bank Admin",
      email: "hassamkhawaja44@gmail.com",
      role: Role.BLOOD_BANK_ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      city: "Gujrat",
      address: "Circular Road, Gujrat (Demo Data)",
      latitude: 32.5812,
      longitude: 74.0825,
    },
  });

  const alShifaBank = await prisma.facility.upsert({
    where: { licenceNo: "LIC-ASB-2026-002" },
    update: {
      name: "Al-Shifa Blood Bank",
      type: FacilityType.BLOOD_BANK,
      city: "Gujrat",
      address: "Circular Road, Gujrat (Demo Data)",
      latitude: 32.5812,
      longitude: 74.0825,
      verificationStatus: VerificationStatus.VERIFIED,
      adminId: bloodBankAdmin.id,
    },
    create: {
      name: "Al-Shifa Blood Bank",
      type: FacilityType.BLOOD_BANK,
      licenceNo: "LIC-ASB-2026-002",
      city: "Gujrat",
      address: "Circular Road, Gujrat (Demo Data)",
      latitude: 32.5812,
      longitude: 74.0825,
      verificationStatus: VerificationStatus.VERIFIED,
      adminId: bloodBankAdmin.id,
    },
  });

  // 4. Hospital Admin (Pending Facility: City Medical Centre)
  const pendingHospitalAdmin = await prisma.user.upsert({
    where: { email: "hassamnaveed44+pending@gmail.com" },
    update: {
      name: "City Medical Centre Admin (Pending)",
      role: Role.HOSPITAL_ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
    },
    create: {
      clerkId: "seed_hospital_pending",
      name: "City Medical Centre Admin (Pending)",
      email: "hassamnaveed44+pending@gmail.com",
      role: Role.HOSPITAL_ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
    },
  });

  await prisma.facility.upsert({
    where: { licenceNo: "LIC-CMC-2026-003" },
    update: {
      name: "City Medical Centre",
      type: FacilityType.HOSPITAL,
      city: "Gujrat",
      address: "GT Road, Gujrat (Demo Data)",
      verificationStatus: VerificationStatus.PENDING,
      adminId: pendingHospitalAdmin.id,
    },
    create: {
      name: "City Medical Centre",
      type: FacilityType.HOSPITAL,
      licenceNo: "LIC-CMC-2026-003",
      city: "Gujrat",
      address: "GT Road, Gujrat (Demo Data)",
      latitude: 32.565,
      longitude: 74.069,
      verificationStatus: VerificationStatus.PENDING,
      adminId: pendingHospitalAdmin.id,
    },
  });

  // 5. Individual User / Donor
  const individualUser = await prisma.user.upsert({
    where: { email: "seomaster936@gmail.com" },
    update: {
      name: "Donor Account (O−)",
      role: Role.INDIVIDUAL,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      city: "Gujrat",
      address: "Model Town, Gujrat (Demo Data)",
      latitude: 32.578,
      longitude: 74.071,
    },
    create: {
      clerkId: "seed_individual_donor",
      name: "Donor Account (O−)",
      email: "seomaster936@gmail.com",
      role: Role.INDIVIDUAL,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      city: "Gujrat",
      address: "Model Town, Gujrat (Demo Data)",
      latitude: 32.578,
      longitude: 74.071,
    },
  });

  const lastDonation = new Date();
  lastDonation.setDate(lastDonation.getDate() - 120);

  const donorProfile = await prisma.donorProfile.upsert({
    where: { userId: individualUser.id },
    update: {
      bloodGroup: BloodGroup.O_NEGATIVE,
      weightKg: 58,
      dateOfBirth: new Date("1999-04-14T00:00:00.000Z"),
      lastDonationDate: lastDonation,
      city: "Gujrat",
      address: "Model Town, Gujrat (Demo Data)",
      latitude: 32.578,
      longitude: 74.071,
    },
    create: {
      userId: individualUser.id,
      bloodGroup: BloodGroup.O_NEGATIVE,
      weightKg: 58,
      dateOfBirth: new Date("1999-04-14T00:00:00.000Z"),
      lastDonationDate: lastDonation,
      city: "Gujrat",
      address: "Model Town, Gujrat (Demo Data)",
      latitude: 32.578,
      longitude: 74.071,
    },
  });

  const existingActiveConsent = await prisma.consentRecord.findFirst({
    where: { donorId: donorProfile.id, withdrawnAt: null },
  });

  if (!existingActiveConsent) {
    await prisma.consentRecord.create({
      data: { donorId: donorProfile.id },
    });
  }

  // 6. Suspended Demo Account (for BR-06 verification)
  await prisma.user.upsert({
    where: { email: "hassamnaveed44+suspended@gmail.com" },
    update: {
      name: "Suspended Test User",
      role: Role.INDIVIDUAL,
      status: AccountStatus.SUSPENDED,
      emailVerified: true,
    },
    create: {
      clerkId: "seed_suspended_demo",
      name: "Suspended Test User",
      email: "hassamnaveed44+suspended@gmail.com",
      role: Role.INDIVIDUAL,
      status: AccountStatus.SUSPENDED,
      emailVerified: true,
    },
  });

  // 7. Seed demo blood units for verified facilities (idempotent by unitCode)
  const addDays = (days: number) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + days);
    return d;
  };

  const demoUnits: Array<{
    unitCode: string;
    facilityId: string;
    bloodGroup: BloodGroup;
    component: BloodComponent;
    collectionDate: Date;
    expiryDate: Date;
    status: UnitStatus;
  }> = [
    // Gujrat City Hospital (O- low stock: 3 usable units; O+ healthy: 6 units; others varied)
    { unitCode: "HF-GCH-DEMO-001", facilityId: gujratHospital.id, bloodGroup: BloodGroup.O_NEGATIVE, component: BloodComponent.PACKED_RED_CELLS, collectionDate: addDays(-39), expiryDate: addDays(3), status: UnitStatus.STORED },
    { unitCode: "HF-GCH-DEMO-002", facilityId: gujratHospital.id, bloodGroup: BloodGroup.O_NEGATIVE, component: BloodComponent.PACKED_RED_CELLS, collectionDate: addDays(-32), expiryDate: addDays(10), status: UnitStatus.STORED },
    { unitCode: "HF-GCH-DEMO-003", facilityId: gujratHospital.id, bloodGroup: BloodGroup.O_NEGATIVE, component: BloodComponent.PACKED_RED_CELLS, collectionDate: addDays(-12), expiryDate: addDays(30), status: UnitStatus.STORED },
    { unitCode: "HF-GCH-DEMO-004", facilityId: gujratHospital.id, bloodGroup: BloodGroup.O_POSITIVE, component: BloodComponent.PACKED_RED_CELLS, collectionDate: addDays(-10), expiryDate: addDays(32), status: UnitStatus.STORED },
    { unitCode: "HF-GCH-DEMO-005", facilityId: gujratHospital.id, bloodGroup: BloodGroup.O_POSITIVE, component: BloodComponent.PACKED_RED_CELLS, collectionDate: addDays(-8), expiryDate: addDays(34), status: UnitStatus.STORED },
    { unitCode: "HF-GCH-DEMO-006", facilityId: gujratHospital.id, bloodGroup: BloodGroup.O_POSITIVE, component: BloodComponent.WHOLE_BLOOD, collectionDate: addDays(-6), expiryDate: addDays(29), status: UnitStatus.STORED },
    { unitCode: "HF-GCH-DEMO-007", facilityId: gujratHospital.id, bloodGroup: BloodGroup.O_POSITIVE, component: BloodComponent.WHOLE_BLOOD, collectionDate: addDays(-4), expiryDate: addDays(31), status: UnitStatus.STORED },
    { unitCode: "HF-GCH-DEMO-008", facilityId: gujratHospital.id, bloodGroup: BloodGroup.O_POSITIVE, component: BloodComponent.FRESH_FROZEN_PLASMA, collectionDate: addDays(-20), expiryDate: addDays(345), status: UnitStatus.STORED },
    { unitCode: "HF-GCH-DEMO-009", facilityId: gujratHospital.id, bloodGroup: BloodGroup.A_POSITIVE, component: BloodComponent.PACKED_RED_CELLS, collectionDate: addDays(-38), expiryDate: addDays(4), status: UnitStatus.STORED },
    { unitCode: "HF-GCH-DEMO-010", facilityId: gujratHospital.id, bloodGroup: BloodGroup.A_POSITIVE, component: BloodComponent.PLATELETS, collectionDate: addDays(-3), expiryDate: addDays(2), status: UnitStatus.STORED },
    { unitCode: "HF-GCH-DEMO-011", facilityId: gujratHospital.id, bloodGroup: BloodGroup.B_POSITIVE, component: BloodComponent.PACKED_RED_CELLS, collectionDate: addDays(-15), expiryDate: addDays(27), status: UnitStatus.STORED },
    { unitCode: "HF-GCH-DEMO-012", facilityId: gujratHospital.id, bloodGroup: BloodGroup.AB_NEGATIVE, component: BloodComponent.PACKED_RED_CELLS, collectionDate: addDays(-45), expiryDate: addDays(-3), status: UnitStatus.EXPIRED },
    { unitCode: "HF-GCH-DEMO-013", facilityId: gujratHospital.id, bloodGroup: BloodGroup.A_NEGATIVE, component: BloodComponent.WHOLE_BLOOD, collectionDate: addDays(0), expiryDate: addDays(35), status: UnitStatus.COLLECTED },

    // Al-Shifa Blood Bank (well-stocked reference facility)
    { unitCode: "HF-ASB-DEMO-001", facilityId: alShifaBank.id, bloodGroup: BloodGroup.O_NEGATIVE, component: BloodComponent.PACKED_RED_CELLS, collectionDate: addDays(-10), expiryDate: addDays(32), status: UnitStatus.STORED },
    { unitCode: "HF-ASB-DEMO-002", facilityId: alShifaBank.id, bloodGroup: BloodGroup.O_NEGATIVE, component: BloodComponent.PACKED_RED_CELLS, collectionDate: addDays(-9), expiryDate: addDays(33), status: UnitStatus.STORED },
    { unitCode: "HF-ASB-DEMO-003", facilityId: alShifaBank.id, bloodGroup: BloodGroup.AB_NEGATIVE, component: BloodComponent.PACKED_RED_CELLS, collectionDate: addDays(-7), expiryDate: addDays(35), status: UnitStatus.STORED },
    { unitCode: "HF-ASB-DEMO-004", facilityId: alShifaBank.id, bloodGroup: BloodGroup.AB_NEGATIVE, component: BloodComponent.FRESH_FROZEN_PLASMA, collectionDate: addDays(-14), expiryDate: addDays(351), status: UnitStatus.STORED },
    { unitCode: "HF-ASB-DEMO-005", facilityId: alShifaBank.id, bloodGroup: BloodGroup.B_NEGATIVE, component: BloodComponent.PLATELETS, collectionDate: addDays(-4), expiryDate: addDays(1), status: UnitStatus.STORED },
  ];

  for (const unit of demoUnits) {
    await prisma.bloodUnit.upsert({
      where: { unitCode: unit.unitCode },
      update: {},
      create: unit,
    });
  }

  // 8. Seed demo blood requests covering PENDING broadcast and REJECTED
  const demoRequests = [
    {
      requestCode: "R-1042",
      requesterId: individualUser.id,
      facilityId: null,
      bloodGroup: BloodGroup.O_NEGATIVE,
      component: BloodComponent.PACKED_RED_CELLS,
      unitsRequired: 2,
      urgency: Urgency.CRITICAL,
      status: RequestStatus.PENDING,
      reason: null,
      searchRadiusKm: 50,
      requesterLat: 32.578,
      requesterLng: 74.071,
    },
    {
      requestCode: "R-1044",
      requesterId: individualUser.id,
      facilityId: null,
      bloodGroup: BloodGroup.AB_NEGATIVE,
      component: BloodComponent.PACKED_RED_CELLS,
      unitsRequired: 2,
      urgency: Urgency.URGENT,
      status: RequestStatus.PENDING,
      reason: null,
      searchRadiusKm: 50,
      requesterLat: 32.578,
      requesterLng: 74.071,
    },
    {
      requestCode: "R-1041",
      requesterId: individualUser.id,
      facilityId: alShifaBank.id,
      bloodGroup: BloodGroup.O_NEGATIVE,
      component: BloodComponent.PACKED_RED_CELLS,
      unitsRequired: 1,
      urgency: Urgency.STANDARD,
      status: RequestStatus.REJECTED,
      reason: "unavailable",
      searchRadiusKm: 50,
      requesterLat: 32.578,
      requesterLng: 74.071,
    },
  ];

  for (const req of demoRequests) {
    const saved = await prisma.bloodRequest.upsert({
      where: { requestCode: req.requestCode },
      update: {},
      create: req,
    });

    if (saved.status === RequestStatus.PENDING) {
      await prisma.bloodRequestTarget.upsert({
        where: {
          requestId_facilityId: {
            requestId: saved.id,
            facilityId: gujratHospital.id,
          },
        },
        update: {},
        create: {
          requestId: saved.id,
          facilityId: gujratHospital.id,
          distanceKm: 0.7,
        },
      });
      await prisma.bloodRequestTarget.upsert({
        where: {
          requestId_facilityId: {
            requestId: saved.id,
            facilityId: alShifaBank.id,
          },
        },
        update: {},
        create: {
          requestId: saved.id,
          facilityId: alShifaBank.id,
          distanceKm: 1.1,
        },
      });
    }
  }

  // Initial seed audit log (idempotent)
  const existingSeedAudit = await prisma.auditLog.findFirst({
    where: { action: "SYSTEM_DEMO_SEEDED" },
  });

  if (!existingSeedAudit) {
    await prisma.auditLog.create({
      data: {
        userId: platformAdmin.id,
        action: "SYSTEM_DEMO_SEEDED",
        entity: "System",
        entityId: "release1-seed",
        details: {
          facilities: [
            gujratHospital.name,
            alShifaBank.name,
            "City Medical Centre (Pending)",
          ],
          rolesSeeded: [
            "INDIVIDUAL",
            "HOSPITAL_ADMIN",
            "BLOOD_BANK_ADMIN",
            "PLATFORM_ADMIN",
          ],
        },
      },
    });
  }

  console.log("Seed completed successfully.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
