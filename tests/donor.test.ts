import { describe, expect, it } from "vitest";
import {
  consentToggleSchema,
  donorProfileSchema,
  evaluateDonorEligibility,
} from "../lib/validators/donor";

describe("Donor Profile, Eligibility & Consent Rules (BR-25, BR-26)", () => {
  it("evaluates ELIGIBLE when age 18–65, weight >= 50 kg, and >= 90 days since last donation", () => {
    const now = new Date("2026-12-16T00:00:00.000Z");
    const result = evaluateDonorEligibility(
      {
        dateOfBirth: new Date("1999-04-14T00:00:00.000Z"),
        weightKg: 58,
        lastDonationDate: new Date("2026-08-01T00:00:00.000Z"),
      },
      now
    );

    expect(result.status).toBe("ELIGIBLE");
    expect(result.isEligible).toBe(true);
    expect(result.checks.every((c) => c.passed === true)).toBe(true);
    expect(result.disclaimer).toMatch(/not clinical screening/i);
  });

  it("marks NOT_ELIGIBLE when weight < 50 kg, age < 18 or > 65, or < 90 days since last donation", () => {
    const now = new Date("2026-12-16T00:00:00.000Z");

    const lowWeight = evaluateDonorEligibility(
      {
        dateOfBirth: new Date("2000-01-01T00:00:00.000Z"),
        weightKg: 47,
        lastDonationDate: null,
      },
      now
    );
    expect(lowWeight.status).toBe("NOT_ELIGIBLE");
    expect(lowWeight.isEligible).toBe(false);

    const tooSoon = evaluateDonorEligibility(
      {
        dateOfBirth: new Date("2000-01-01T00:00:00.000Z"),
        weightKg: 65,
        lastDonationDate: new Date("2026-11-01T00:00:00.000Z"),
      },
      now
    );
    expect(tooSoon.status).toBe("NOT_ELIGIBLE");
    expect(tooSoon.checks.find((c) => c.key === "INTERVAL")?.passed).toBe(
      false
    );

    const under18 = evaluateDonorEligibility(
      {
        dateOfBirth: new Date("2012-01-01T00:00:00.000Z"),
        weightKg: 55,
        lastDonationDate: null,
      },
      now
    );
    expect(under18.status).toBe("NOT_ELIGIBLE");
    expect(under18.checks.find((c) => c.key === "AGE")?.passed).toBe(false);
  });

  it("marks INCOMPLETE when required profile fields are missing", () => {
    const incomplete = evaluateDonorEligibility({
      dateOfBirth: null,
      weightKg: null,
      lastDonationDate: null,
    });
    expect(incomplete.status).toBe("INCOMPLETE");
    expect(incomplete.isEligible).toBe(false);
  });

  it("validates donorProfileSchema and consentToggleSchema", () => {
    expect(
      donorProfileSchema.safeParse({
        bloodGroup: "O_NEGATIVE",
        weightKg: 55,
        dateOfBirth: "1998-05-10",
        lastDonationDate: "",
        city: "Gujrat",
      }).success
    ).toBe(true);

    expect(
      donorProfileSchema.safeParse({
        bloodGroup: "O_NEGATIVE",
        weightKg: 10,
      }).success
    ).toBe(false);

    expect(consentToggleSchema.safeParse({ action: "GRANT" }).success).toBe(
      true
    );
    expect(consentToggleSchema.safeParse({ action: "WITHDRAW" }).success).toBe(
      true
    );
  });
});
