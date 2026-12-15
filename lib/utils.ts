import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { BloodComponent, BloodGroup, Role } from "@prisma/client";

/**
 * Merges Tailwind CSS class names safely.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const BLOOD_GROUP_LABELS: Record<BloodGroup, string> = {
  O_POSITIVE: "O+",
  O_NEGATIVE: "O−",
  A_POSITIVE: "A+",
  A_NEGATIVE: "A−",
  B_POSITIVE: "B+",
  B_NEGATIVE: "B−",
  AB_POSITIVE: "AB+",
  AB_NEGATIVE: "AB−",
};

export const COMPONENT_LABELS: Record<BloodComponent, string> = {
  WHOLE_BLOOD: "Whole Blood",
  PACKED_RED_CELLS: "Packed Red Cells",
  FRESH_FROZEN_PLASMA: "Fresh Frozen Plasma",
  PLATELETS: "Platelets",
};

export const ROLE_LABELS: Record<Role, string> = {
  INDIVIDUAL: "Individual / Donor",
  HOSPITAL_ADMIN: "Hospital Administrator",
  BLOOD_BANK_ADMIN: "Blood Bank Administrator",
  PLATFORM_ADMIN: "Platform Administrator",
};

/**
 * Returns the default portal route for a given user role.
 */
export function getPortalPathForRole(role: Role): string {
  switch (role) {
    case "INDIVIDUAL":
      return "/donor";
    case "HOSPITAL_ADMIN":
    case "BLOOD_BANK_ADMIN":
      return "/facility";
    case "PLATFORM_ADMIN":
      return "/admin";
  }
}
