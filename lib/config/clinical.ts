import type { BloodComponent, UnitStatus } from "@prisma/client";

export interface ComponentShelfConfig {
  defaultShelfLifeDays: number;
  redThresholdDays: number;
  amberThresholdDays: number;
}

/**
 * Configurable component shelf-life and expiry warning thresholds (BR-09, BR-15).
 * Values are defaults for Release 1 and should be confirmed with clinical domain leads.
 */
export const COMPONENT_CONFIG: Record<BloodComponent, ComponentShelfConfig> = {
  WHOLE_BLOOD: {
    defaultShelfLifeDays: 35,
    redThresholdDays: 5,
    amberThresholdDays: 14,
  },
  PACKED_RED_CELLS: {
    defaultShelfLifeDays: 42,
    redThresholdDays: 5,
    amberThresholdDays: 14,
  },
  FRESH_FROZEN_PLASMA: {
    defaultShelfLifeDays: 365,
    redThresholdDays: 14,
    amberThresholdDays: 30,
  },
  PLATELETS: {
    defaultShelfLifeDays: 5,
    redThresholdDays: 1,
    amberThresholdDays: 3,
  },
};

export const LOW_STOCK_THRESHOLD = 5;

/**
 * Preliminary donor eligibility defaults (BR-26) — record check only, not clinical clearance.
 */
export const ELIGIBILITY_DEFAULTS = {
  minAgeYears: 18,
  maxAgeYears: 65,
  minWeightKg: 50,
  minDaysSinceLastDonation: 90,
} as const;

/**
 * Computes default expiry date from collection date and component shelf life (BR-09).
 */
export function computeDefaultExpiryDate(
  component: BloodComponent,
  collectionDate: Date
): Date {
  const days = COMPONENT_CONFIG[component].defaultShelfLifeDays;
  const expiry = new Date(collectionDate.getTime());
  expiry.setUTCDate(expiry.getUTCDate() + days);
  return expiry;
}

export type ExpiryColor = "RED" | "AMBER" | "GREEN" | "NEUTRAL";

export interface ExpirySeverity {
  color: ExpiryColor;
  label: string;
  daysRemaining: number;
  isExpired: boolean;
}

/**
 * Evaluates unit expiry colour and human-readable label (BR-15).
 */
export function getExpirySeverity(
  component: BloodComponent,
  expiryDate: Date,
  status: UnitStatus,
  now: Date = new Date()
): ExpirySeverity {
  const msPerDay = 1000 * 60 * 60 * 24;
  const daysRemaining = Math.ceil(
    (expiryDate.getTime() - now.getTime()) / msPerDay
  );

  if (status === "USED") {
    return { color: "NEUTRAL", label: "Used", daysRemaining, isExpired: false };
  }
  if (status === "DISCARDED") {
    return {
      color: "NEUTRAL",
      label: "Discarded",
      daysRemaining,
      isExpired: daysRemaining <= 0,
    };
  }
  if (status === "EXPIRED" || expiryDate.getTime() <= now.getTime()) {
    return {
      color: "RED",
      label: "Expired",
      daysRemaining,
      isExpired: true,
    };
  }

  const { redThresholdDays, amberThresholdDays } = COMPONENT_CONFIG[component];
  if (daysRemaining <= redThresholdDays) {
    return {
      color: "RED",
      label: "Expiring Soon",
      daysRemaining,
      isExpired: false,
    };
  }
  if (daysRemaining <= amberThresholdDays) {
    return {
      color: "AMBER",
      label: "Monitor",
      daysRemaining,
      isExpired: false,
    };
  }
  return {
    color: "GREEN",
    label: "Healthy",
    daysRemaining,
    isExpired: false,
  };
}
