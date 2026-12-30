import { describe, expect, it } from "vitest";
import {
  computeDefaultExpiryDate,
  getExpirySeverity,
} from "../lib/config/clinical";
import { ServiceError } from "../lib/validators/admin";
import {
  createUnitSchema,
  validateUnitTransition,
} from "../lib/validators/inventory";

describe("Inventory & Unit Lifecycle Rules", () => {
  it("computes default expiry date from component shelf life (BR-09)", () => {
    const collected = new Date("2026-12-01T00:00:00.000Z");

    const plateletsExpiry = computeDefaultExpiryDate("PLATELETS", collected);
    expect(plateletsExpiry.toISOString().slice(0, 10)).toBe("2026-12-06");

    const rbcExpiry = computeDefaultExpiryDate("PACKED_RED_CELLS", collected);
    expect(rbcExpiry.toISOString().slice(0, 10)).toBe("2027-01-12");

    const wbExpiry = computeDefaultExpiryDate("WHOLE_BLOOD", collected);
    expect(wbExpiry.toISOString().slice(0, 10)).toBe("2027-01-05");
  });

  it("rejects units where expiry date is not strictly after collection date (BR-08)", () => {
    const sameDate = createUnitSchema.safeParse({
      bloodGroup: "O_POSITIVE",
      component: "PACKED_RED_CELLS",
      collectionDate: "2026-12-10T00:00:00.000Z",
      expiryDate: "2026-12-10T00:00:00.000Z",
    });
    expect(sameDate.success).toBe(false);

    const earlierExpiry = createUnitSchema.safeParse({
      bloodGroup: "A_NEGATIVE",
      component: "WHOLE_BLOOD",
      collectionDate: "2026-12-10T00:00:00.000Z",
      expiryDate: "2026-12-05T00:00:00.000Z",
    });
    expect(earlierExpiry.success).toBe(false);
  });

  it("accepts valid unit payload with auto-calculated expiry when omitted", () => {
    const valid = createUnitSchema.safeParse({
      bloodGroup: "O_NEGATIVE",
      component: "PLATELETS",
      collectionDate: "2026-12-10T00:00:00.000Z",
    });
    expect(valid.success).toBe(true);
  });

  it("enforces unit lifecycle state machine (BR-10) and blocks manual reservation bypass", () => {
    expect(() =>
      validateUnitTransition("COLLECTED", "STORED")
    ).not.toThrow();
    expect(() =>
      validateUnitTransition("STORED", "DISCARDED")
    ).not.toThrow();
    expect(() =>
      validateUnitTransition("EXPIRED", "DISCARDED")
    ).not.toThrow();
    expect(() => validateUnitTransition("ISSUED", "USED")).not.toThrow();

    // Invalid transitions
    expect(() =>
      validateUnitTransition("DISCARDED", "STORED")
    ).toThrowError(ServiceError);
    expect(() => validateUnitTransition("USED", "STORED")).toThrowError(
      ServiceError
    );
    expect(() =>
      validateUnitTransition("COLLECTED", "DISCARDED")
    ).toThrowError(ServiceError);

    // Request-managed transitions blocked on manual endpoint, allowed when transaction-managed
    expect(() =>
      validateUnitTransition("STORED", "RESERVED", {
        allowRequestManaged: false,
      })
    ).toThrowError(/reservation/i);

    expect(() =>
      validateUnitTransition("STORED", "RESERVED", {
        allowRequestManaged: true,
      })
    ).not.toThrow();
  });

  it("computes RED, AMBER, and GREEN expiry colours with labels per component (BR-15)", () => {
    const now = new Date("2026-12-16T00:00:00.000Z");

    const expired = getExpirySeverity(
      "PACKED_RED_CELLS",
      new Date("2026-12-15T00:00:00.000Z"),
      "STORED",
      now
    );
    expect(expired.color).toBe("RED");
    expect(expired.label).toBe("Expired");
    expect(expired.isExpired).toBe(true);

    const redSoon = getExpirySeverity(
      "PACKED_RED_CELLS",
      new Date("2026-12-19T00:00:00.000Z"),
      "STORED",
      now
    );
    expect(redSoon.color).toBe("RED");
    expect(redSoon.label).toBe("Expiring Soon");

    const amberMonitor = getExpirySeverity(
      "PACKED_RED_CELLS",
      new Date("2026-12-26T00:00:00.000Z"),
      "STORED",
      now
    );
    expect(amberMonitor.color).toBe("AMBER");
    expect(amberMonitor.label).toBe("Monitor");

    const healthy = getExpirySeverity(
      "PACKED_RED_CELLS",
      new Date("2027-01-15T00:00:00.000Z"),
      "STORED",
      now
    );
    expect(healthy.color).toBe("GREEN");
    expect(healthy.label).toBe("Healthy");
  });
});
