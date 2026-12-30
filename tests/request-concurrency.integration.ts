import assert from "node:assert/strict";
import crypto from "node:crypto";
import { db } from "../lib/db";
import type { AuthenticatedActor } from "../lib/rbac";
import {
  acceptRequestWithFefoReservation,
  fulfilBloodRequest,
} from "../lib/services/request.service";

/**
 * Real PostgreSQL concurrency + closer-facility priority integration test.
 * Verifies:
 * 1) Parallel accept attempts against a single unit allow exactly one winner.
 * 2) A strictly closer facility accepting an ACCEPTED request releases the farther
 *    facility's unit back to STORED and reserves its own unit atomically.
 * 3) Parallel fulfil attempts issue the winning unit exactly once.
 */
async function runConcurrencyTest() {
  const tag = crypto.randomBytes(4).toString("hex");

  const farAdmin = await db.user.create({
    data: {
      clerkId: `conc_far_${tag}`,
      name: "Far Hospital Admin",
      email: `conc-far-${tag}@example.test`,
      role: "HOSPITAL_ADMIN",
      status: "ACTIVE",
      emailVerified: true,
    },
  });

  const nearAdmin = await db.user.create({
    data: {
      clerkId: `conc_near_${tag}`,
      name: "Near Hospital Admin",
      email: `conc-near-${tag}@example.test`,
      role: "HOSPITAL_ADMIN",
      status: "ACTIVE",
      emailVerified: true,
    },
  });

  const requesterUser = await db.user.create({
    data: {
      clerkId: `conc_req_${tag}`,
      name: "Concurrency Requester",
      email: `conc-req-${tag}@example.test`,
      role: "INDIVIDUAL",
      status: "ACTIVE",
      emailVerified: true,
    },
  });

  const farFacility = await db.facility.create({
    data: {
      name: `Far Hospital ${tag}`,
      type: "HOSPITAL",
      licenceNo: `LIC-FAR-${tag}`,
      city: "Gujrat",
      address: "Far Lane",
      latitude: 32.65,
      longitude: 74.15,
      verificationStatus: "VERIFIED",
      adminId: farAdmin.id,
    },
  });

  const nearFacility = await db.facility.create({
    data: {
      name: `Near Hospital ${tag}`,
      type: "HOSPITAL",
      licenceNo: `LIC-NEAR-${tag}`,
      city: "Gujrat",
      address: "Near Lane",
      latitude: 32.575,
      longitude: 74.073,
      verificationStatus: "VERIFIED",
      adminId: nearAdmin.id,
    },
  });

  const makeActor = (
    user: typeof farAdmin,
    fac: typeof farFacility
  ): AuthenticatedActor => ({
    id: user.id,
    clerkId: user.clerkId,
    name: user.name,
    email: user.email,
    role: "HOSPITAL_ADMIN",
    status: "ACTIVE",
    emailVerified: true,
    city: fac.city,
    address: fac.address,
    latitude: fac.latitude,
    longitude: fac.longitude,
    facility: {
      id: fac.id,
      name: fac.name,
      type: fac.type,
      licenceNo: fac.licenceNo,
      city: fac.city,
      address: fac.address,
      latitude: fac.latitude,
      longitude: fac.longitude,
      verificationStatus: fac.verificationStatus,
      rejectionReason: null,
    },
  });

  const farActor = makeActor(farAdmin, farFacility);
  const nearActor = makeActor(nearAdmin, nearFacility);

  try {
    const farUnit = await db.bloodUnit.create({
      data: {
        unitCode: `HF-FAR-${tag}-1`,
        facilityId: farFacility.id,
        bloodGroup: "O_NEGATIVE",
        component: "PACKED_RED_CELLS",
        collectionDate: new Date(Date.now() - 86400_000),
        expiryDate: new Date(Date.now() + 10 * 86400_000),
        status: "STORED",
      },
    });

    const nearUnit = await db.bloodUnit.create({
      data: {
        unitCode: `HF-NEAR-${tag}-1`,
        facilityId: nearFacility.id,
        bloodGroup: "O_NEGATIVE",
        component: "PACKED_RED_CELLS",
        collectionDate: new Date(Date.now() - 86400_000),
        expiryDate: new Date(Date.now() + 10 * 86400_000),
        status: "STORED",
      },
    });

    const reqA = await db.bloodRequest.create({
      data: {
        requestCode: `R-CA-${tag}`,
        requesterId: requesterUser.id,
        facilityId: null,
        bloodGroup: "O_NEGATIVE",
        component: "PACKED_RED_CELLS",
        unitsRequired: 1,
        urgency: "CRITICAL",
        status: "PENDING",
        targets: {
          create: [{ facilityId: farFacility.id, distanceKm: 12.0 }],
        },
      },
    });

    const reqB = await db.bloodRequest.create({
      data: {
        requestCode: `R-CB-${tag}`,
        requesterId: requesterUser.id,
        facilityId: null,
        bloodGroup: "O_NEGATIVE",
        component: "PACKED_RED_CELLS",
        unitsRequired: 1,
        urgency: "CRITICAL",
        status: "PENDING",
        targets: {
          create: [{ facilityId: farFacility.id, distanceKm: 12.0 }],
        },
      },
    });

    // 1. Parallel accept competition on Far Hospital's single unit
    const acceptResults = await Promise.allSettled([
      acceptRequestWithFefoReservation(farActor, reqA.id),
      acceptRequestWithFefoReservation(farActor, reqB.id),
    ]);
    assert.equal(
      acceptResults.filter((r) => r.status === "fulfilled").length,
      1,
      "Expected exactly 1 concurrent accept on single unit to win"
    );

    // 2. Closer-facility takeover test on Request C
    const reqC = await db.bloodRequest.create({
      data: {
        requestCode: `R-CC-${tag}`,
        requesterId: requesterUser.id,
        facilityId: null,
        bloodGroup: "O_NEGATIVE",
        component: "PACKED_RED_CELLS",
        unitsRequired: 1,
        urgency: "CRITICAL",
        status: "PENDING",
        targets: {
          create: [
            { facilityId: farFacility.id, distanceKm: 12.0 },
            { facilityId: nearFacility.id, distanceKm: 2.1 },
          ],
        },
      },
    });

    // Reset farUnit to STORED cleanly by creating a fresh unit on farFacility for reqC
    const farUnit2 = await db.bloodUnit.create({
      data: {
        unitCode: `HF-FAR-${tag}-2`,
        facilityId: farFacility.id,
        bloodGroup: "O_NEGATIVE",
        component: "PACKED_RED_CELLS",
        collectionDate: new Date(Date.now() - 86400_000),
        expiryDate: new Date(Date.now() + 12 * 86400_000),
        status: "STORED",
      },
    });

    const firstAccept = await acceptRequestWithFefoReservation(farActor, reqC.id);
    assert.equal(firstAccept.claimMode, "INITIAL_ACCEPT");

    const closerAccept = await acceptRequestWithFefoReservation(nearActor, reqC.id);
    assert.equal(closerAccept.claimMode, "CLOSER_OVERRIDE");
    assert.equal(closerAccept.request.facilityId, nearFacility.id);

    // Verify farUnit2 was released back to STORED
    const releasedFarUnit = await db.bloodUnit.findUniqueOrThrow({
      where: { id: farUnit2.id },
    });
    assert.equal(releasedFarUnit.status, "STORED");
    assert.equal(releasedFarUnit.requestId, null);

    // 3. Parallel fulfil on reqC by nearActor -> only 1 succeeds
    const fulfilResults = await Promise.allSettled([
      fulfilBloodRequest(nearActor, reqC.id),
      fulfilBloodRequest(nearActor, reqC.id),
      fulfilBloodRequest(nearActor, reqC.id),
    ]);
    assert.equal(
      fulfilResults.filter((r) => r.status === "fulfilled").length,
      1,
      "Expected exactly 1 concurrent fulfil to succeed"
    );

    const issuedNearUnit = await db.bloodUnit.findUniqueOrThrow({
      where: { id: nearUnit.id },
    });
    assert.equal(issuedNearUnit.status, "ISSUED");
    assert.equal(issuedNearUnit.requestId, reqC.id);
    void farUnit;

    console.log(
      "CONCURRENCY & CLOSER-PRIORITY TEST PASSED: 1/2 parallel accepts won; closer facility override released farther unit; 1/3 parallel fulfils won."
    );
  } finally {
    const userIds = [farAdmin.id, nearAdmin.id, requesterUser.id];
    const facIds = [farFacility.id, nearFacility.id];
    await db.auditLog.deleteMany({ where: { userId: { in: userIds } } });
    await db.notification.deleteMany({ where: { userId: { in: userIds } } });
    await db.bloodUnit.deleteMany({ where: { facilityId: { in: facIds } } });
    await db.bloodRequestTarget.deleteMany({
      where: { facilityId: { in: facIds } },
    });
    await db.bloodRequest.deleteMany({
      where: { requesterId: requesterUser.id },
    });
    await db.facility.deleteMany({ where: { id: { in: facIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  }
}

runConcurrencyTest().catch((err) => {
  console.error("CONCURRENCY TEST FAILED:", err);
  process.exit(1);
});
