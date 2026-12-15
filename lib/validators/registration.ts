import { z } from "zod";

export const BLOOD_GROUPS = [
  "O_POSITIVE",
  "O_NEGATIVE",
  "A_POSITIVE",
  "A_NEGATIVE",
  "B_POSITIVE",
  "B_NEGATIVE",
  "AB_POSITIVE",
  "AB_NEGATIVE",
] as const;

const individualRegistrationSchema = z.object({
  role: z.literal("INDIVIDUAL"),
  name: z.string().trim().min(2, "Full name is required").max(100),
  bloodGroup: z.enum(BLOOD_GROUPS).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  address: z.string().trim().min(3).max(200).optional(),
});

const facilityRegistrationSchema = z.object({
  role: z.enum(["HOSPITAL_ADMIN", "BLOOD_BANK_ADMIN"]),
  name: z.string().trim().min(2, "Administrator name is required").max(100),
  facilityName: z.string().trim().min(3, "Facility name is required").max(140),
  licenceNo: z
    .string()
    .trim()
    .min(4, "Licence number must be at least 4 characters")
    .max(60),
  city: z.string().trim().min(2, "City is required").max(80),
  address: z.string().trim().min(4, "Address is required").max(200),
});

export const registerAccountSchema = z.discriminatedUnion("role", [
  individualRegistrationSchema,
  facilityRegistrationSchema,
]);

export type RegisterAccountInput = z.infer<typeof registerAccountSchema>;
