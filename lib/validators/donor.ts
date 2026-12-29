import { z } from "zod";
import type { BloodGroup } from "@prisma/client";
import { ELIGIBILITY_DEFAULTS } from "@/lib/config/clinical";
import { BLOOD_GROUPS } from "@/lib/validators/registration";

const optionalDateField = z
  .union([z.coerce.date(), z.literal(""), z.null(), z.undefined()])
  .transform((val) => (val instanceof Date && !Number.isNaN(val.getTime()) ? val : null))
  .refine((val) => val === null || val.getTime() <= Date.now(), {
    message: "Date cannot be in the future.",
  });

const optionalWeightField = z
  .union([z.coerce.number(), z.literal(""), z.null(), z.undefined()])
  .transform((val) =>
    typeof val === "number" && Number.isFinite(val) ? val : null
  )
  .refine((val) => val === null || (val >= 25 && val <= 250), {
    message: "Weight must be between 25 kg and 250 kg.",
  });

const optionalCoordField = (min: number, max: number, label: string) =>
  z
    .union([z.coerce.number(), z.literal(""), z.null(), z.undefined()])
    .transform((val) =>
      typeof val === "number" && Number.isFinite(val) ? val : null
    )
    .refine((val) => val === null || (val >= min && val <= max), {
      message: `${label} must be between ${min} and ${max}.`,
    })
    .optional()
    .default(null);

export const donorProfileSchema = z.object({
  bloodGroup: z.enum(BLOOD_GROUPS as readonly [BloodGroup, ...BloodGroup[]]),
  weightKg: optionalWeightField,
  dateOfBirth: optionalDateField,
  lastDonationDate: optionalDateField,
  city: z.string().trim().max(80).optional().nullable(),
  address: z.string().trim().max(200).optional().nullable(),
  latitude: optionalCoordField(-90, 90, "Latitude"),
  longitude: optionalCoordField(-180, 180, "Longitude"),
});

export type DonorProfileInput = z.infer<typeof donorProfileSchema>;

export const consentToggleSchema = z.object({
  action: z.enum(["GRANT", "WITHDRAW"]),
});

export type ConsentToggleInput = z.infer<typeof consentToggleSchema>;

export interface EligibilityRuleResult {
  key: "AGE" | "WEIGHT" | "INTERVAL";
  label: string;
  passed: boolean | null;
  detail: string;
}

export interface EligibilityEvaluation {
  status: "ELIGIBLE" | "NOT_ELIGIBLE" | "INCOMPLETE";
  isEligible: boolean;
  checks: EligibilityRuleResult[];
  disclaimer: string;
}

function calculateAgeYears(dob: Date, now: Date): number {
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - dob.getUTCMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && now.getUTCDate() < dob.getUTCDate())
  ) {
    age -= 1;
  }
  return age;
}

/**
 * Evaluates preliminary donor eligibility based on configurable defaults (BR-26).
 * Record check only — never a substitute for clinical screening.
 */
export function evaluateDonorEligibility(
  profile: {
    dateOfBirth: Date | null;
    weightKg: number | null;
    lastDonationDate: Date | null;
  } | null,
  now: Date = new Date()
): EligibilityEvaluation {
  const disclaimer =
    "Preliminary record check only — not clinical screening or medical clearance.";

  if (!profile) {
    return {
      status: "INCOMPLETE",
      isEligible: false,
      checks: [
        {
          key: "AGE",
          label: `Age ${ELIGIBILITY_DEFAULTS.minAgeYears}–${ELIGIBILITY_DEFAULTS.maxAgeYears} years`,
          passed: null,
          detail: "Save your donor profile with date of birth.",
        },
        {
          key: "WEIGHT",
          label: `Weight ≥ ${ELIGIBILITY_DEFAULTS.minWeightKg} kg`,
          passed: null,
          detail: "Save your donor profile with weight in kg.",
        },
        {
          key: "INTERVAL",
          label: `≥ ${ELIGIBILITY_DEFAULTS.minDaysSinceLastDonation} days since last donation`,
          passed: null,
          detail: "Save your donor profile to evaluate donation interval.",
        },
      ],
      disclaimer,
    };
  }

  let ageCheck: EligibilityRuleResult;
  if (!profile.dateOfBirth) {
    ageCheck = {
      key: "AGE",
      label: `Age ${ELIGIBILITY_DEFAULTS.minAgeYears}–${ELIGIBILITY_DEFAULTS.maxAgeYears} years`,
      passed: null,
      detail: "Date of birth not recorded.",
    };
  } else {
    const age = calculateAgeYears(profile.dateOfBirth, now);
    const passed =
      age >= ELIGIBILITY_DEFAULTS.minAgeYears &&
      age <= ELIGIBILITY_DEFAULTS.maxAgeYears;
    ageCheck = {
      key: "AGE",
      label: `Age ${ELIGIBILITY_DEFAULTS.minAgeYears}–${ELIGIBILITY_DEFAULTS.maxAgeYears} years`,
      passed,
      detail: passed
        ? `Age ${age} years meets preliminary range.`
        : `Age ${age} years is outside ${ELIGIBILITY_DEFAULTS.minAgeYears}–${ELIGIBILITY_DEFAULTS.maxAgeYears} range.`,
    };
  }

  let weightCheck: EligibilityRuleResult;
  if (profile.weightKg === null || profile.weightKg === undefined) {
    weightCheck = {
      key: "WEIGHT",
      label: `Weight ≥ ${ELIGIBILITY_DEFAULTS.minWeightKg} kg`,
      passed: null,
      detail: "Weight not recorded.",
    };
  } else {
    const passed = profile.weightKg >= ELIGIBILITY_DEFAULTS.minWeightKg;
    weightCheck = {
      key: "WEIGHT",
      label: `Weight ≥ ${ELIGIBILITY_DEFAULTS.minWeightKg} kg`,
      passed,
      detail: passed
        ? `${profile.weightKg} kg meets minimum threshold.`
        : `${profile.weightKg} kg is below ${ELIGIBILITY_DEFAULTS.minWeightKg} kg minimum.`,
    };
  }

  let intervalCheck: EligibilityRuleResult;
  if (!profile.lastDonationDate) {
    intervalCheck = {
      key: "INTERVAL",
      label: `≥ ${ELIGIBILITY_DEFAULTS.minDaysSinceLastDonation} days since last donation`,
      passed: true,
      detail: "No prior donation recorded (first-time donor interval clear).",
    };
  } else {
    const daysSince = Math.floor(
      (now.getTime() - profile.lastDonationDate.getTime()) /
        (1000 * 60 * 60 * 24)
    );
    const passed = daysSince >= ELIGIBILITY_DEFAULTS.minDaysSinceLastDonation;
    intervalCheck = {
      key: "INTERVAL",
      label: `≥ ${ELIGIBILITY_DEFAULTS.minDaysSinceLastDonation} days since last donation`,
      passed,
      detail: passed
        ? `${daysSince} days since last donation (meets ${ELIGIBILITY_DEFAULTS.minDaysSinceLastDonation}-day interval).`
        : `Only ${daysSince} days since last donation (${ELIGIBILITY_DEFAULTS.minDaysSinceLastDonation - daysSince} day(s) remaining).`,
    };
  }

  const checks = [ageCheck, weightCheck, intervalCheck];
  const hasFailed = checks.some((c) => c.passed === false);
  const hasIncomplete = checks.some((c) => c.passed === null);

  const status = hasFailed
    ? "NOT_ELIGIBLE"
    : hasIncomplete
      ? "INCOMPLETE"
      : "ELIGIBLE";

  return {
    status,
    isEligible: status === "ELIGIBLE",
    checks,
    disclaimer,
  };
}
