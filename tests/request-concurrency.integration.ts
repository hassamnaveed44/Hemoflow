import assert from "node:assert/strict";
import crypto from "node:crypto";
import { db } from "../lib/db";
import type { AuthenticatedActor } from "../lib/rbac";
import {
  acceptRequestWithFefoReservation,
  fulfilBloodRequest,
} from "../lib/services/request.service";

/**
 * Real PostgreSQL concurrency integration test (BR-11, BR-14, BR-23).
 * Verifies that parallel accept or fulfil attempts against a single unit
 * allow exactly one winner and never reserve or issue the unit twice.
 */
async function runConcurrencyTest() {
  const tag = crypto.randomBytes(4).toString("hex");
  const adminClerkId = `conc_admin_${tag}`;
  const requesterClerkId = `conc_req_${tag}`;

  const adminUser = await db.user.create({
    data: {
      clerkId: adminClerkId,
      name: "Concurrency Admin",
      email: `conc-admin-${tag}@example.test`,
      role: "HOSPITAL_ADMIN",
      status: "ACTIVE",
      emailVerified: true,
    },
  });

  const requesterUser = await db.user.create({
    data: {
      clerkId: requesterClerkId,
      name: "Concurrency Requester",
      email: `conc-req-${tag}@example.test`,
      role: "INDIVIDUAL",
      status: "ACTIVE",
      emailVerified: true,
    },
  });

  const facility = await db.facility.create({
    data: {
      name: `Concurrency Hospital ${tag}`,
      type: "HOSPITAL",
      licenceNo: `LIC-CONC-${tag}`,
      city: "Gujrat",
      address: "Test Lane",
      verificationStatus: "VERIFIED",
      adminId: adminUser.id,
    },
  });

  const actor: AuthenticatedActor = {
    id: adminUser.id,
    clerkId: adminUser.clerkId,
    name: adminUser.name,
    email: adminUser.email,
    role: "HOSPITAL_ADMIN",
    status: "ACTIVE",
    emailVerified: true,
    facility: {
      id: facility.id,
      name: facility.name,
      type: facility.type,
      licenceNo: facility.licenceNo,
      city: facility.city,
      address: facility.address,
      verificationStatus: facility.verificationStatus,
      rejectionReason: null,
    },
  };

  try {
    const unit = await db.bloodUnit.create({
      data: {
        unitCode: `HF-CONC-${tag}-1`,
        facilityId: facility.id,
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
        facilityId: facility.id,
        bloodGroup: "O_NEGATIVE",
        component: "PACKED_RED_CELLS",
        unitsRequired: 1,
        urgency: "CRITICAL",
        status: "PENDING",
      },
    });

    const reqB = await db.bloodRequest.create({
      data: {
        requestCode: `R-CB-${tag}`,
        requesterId: requesterUser.id,
        facilityId: facility.id,
        bloodGroup: "O_NEGATIVE",
        component: "PACKED_RED_CELLS",
        unitsRequired: 1,
        urgency: "CRITICAL",
        status: "PENDING",
      },
    });

    // 1. Fire two parallel accept attempts competing for the single STORED unit
    const acceptResults = await Promise.allSettled([
      acceptRequestWithFefoReservation(actor, reqA.id),
      acceptRequestWithFefoReservation(actor, reqB.id),
    ]);

    const acceptSuccesses = acceptResults.filter(
      (r) => r.status === "fulfilled"
    );
    const acceptFailures = acceptResults.filter((r) => r.status === "rejected");

    assert.equal(
      acceptSuccesses.length,
      1,
      `Expected exactly 1 concurrent accept to succeed, got ${acceptSuccesses.length}`
    );
    assert.equal(acceptFailures.length, 1);

    const winningRequestId =
      acceptSuccesses[0].status === "fulfilled"
        ? acceptSuccesses[0].value.request.id
        : "";

    // 2. Fire three parallel fulfil attempts on the winning request
    const fulfilResults = await Promise.allSettled([
      fulfilBloodRequest(actor, winningRequestId),
      fulfilBloodRequest(actor, winningRequestId),
      fulfilBloodRequest(actor, winningRequestId),
    ]);

    const fulfilSuccesses = fulfilResults.filter(
      (r) => r.status === "fulfilled"
    );
    const fulfilFailures = fulfilResults.filter((r) => r.status === "rejected");

    assert.equal(
      fulfilSuccesses.length,
      1,
      `Expected exactly 1 concurrent fulfil to succeed, got ${fulfilSuccesses.length}`
    );
    assert.equal(fulfilFailures.length, 2);

    const finalUnit = await db.bloodUnit.findUniqueOrThrow({
      where: { id: unit.id },
    });
    assert.equal(finalUnit.status, "ISSUED");
    assert.equal(finalUnit.requestId, winningRequestId);

    console.log(
      "CONCURRENCY TEST PASSED: 1/2 parallel accepts won; 1/3 parallel fulfils won; unit issued exactly once."
    );
  } finally {
    await db.auditLog.deleteMany({
      where: {
        OR: [{ userId: adminUser.id }, { userId: requesterUser.id }],
      },
    });
    await db.notification.deleteMany({
      where: {
        OR: [{ userId: adminUser.id }, { userId: requesterUser.id }],
      },
    });
    await db.bloodUnit.deleteMany({ where: { facilityId: facility.id } });
    await db.bloodRequest.deleteMany({ where: { facilityId: facility.id } });
    await db.facility.deleteMany({ where: { id: facility.id } });
    await db.user.deleteMany({
      where: { id: { in: [adminUser.id, requesterUser.id] } },
    });
    await db.$disconnect();
  }
}

runConcurrencyTest().catch((err) => {
  console.error("CONCURRENCY TEST FAILED:", err);
  process.exit(1);
});
