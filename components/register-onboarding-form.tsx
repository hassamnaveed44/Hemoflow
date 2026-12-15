"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Droplets, HeartHandshake, Loader2 } from "lucide-react";
import { BLOOD_GROUP_LABELS, cn } from "@/lib/utils";
import { BLOOD_GROUPS } from "@/lib/validators/registration";

type SelectableRole = "INDIVIDUAL" | "HOSPITAL_ADMIN" | "BLOOD_BANK_ADMIN";

const ROLE_OPTIONS: {
  value: SelectableRole;
  title: string;
  subtitle: string;
  icon: typeof HeartHandshake;
}[] = [
  {
    value: "INDIVIDUAL",
    title: "Individual / Donor",
    subtitle: "Personal blood group, consent, and emergency requests",
    icon: HeartHandshake,
  },
  {
    value: "HOSPITAL_ADMIN",
    title: "Hospital Admin",
    subtitle: "Manage hospital blood units and incoming requests",
    icon: Building2,
  },
  {
    value: "BLOOD_BANK_ADMIN",
    title: "Blood Bank Admin",
    subtitle: "Manage blood bank stock and inter-facility fulfilment",
    icon: Droplets,
  },
];

export function RegisterOnboardingForm({
  verifiedEmail,
}: {
  verifiedEmail: string | null;
}) {
  const router = useRouter();
  const [role, setRole] = useState<SelectableRole>("INDIVIDUAL");
  const [name, setName] = useState("");
  const [bloodGroup, setBloodGroup] = useState<string>("");
  const [facilityName, setFacilityName] = useState("");
  const [licenceNo, setLicenceNo] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFacility = role !== "INDIVIDUAL";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const payload =
        role === "INDIVIDUAL"
          ? {
              role,
              name,
              ...(bloodGroup ? { bloodGroup } : {}),
              ...(city.trim() ? { city: city.trim() } : {}),
              ...(address.trim() ? { address: address.trim() } : {}),
            }
          : {
              role,
              name,
              facilityName,
              licenceNo,
              city,
              address,
            };

      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to complete registration.");
        setSubmitting(false);
        return;
      }

      router.push("/portal");
      router.refresh();
    } catch {
      setError("Network error while completing registration.");
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-200 bg-white p-6 md:p-7 shadow-sm space-y-6"
    >
      <div className="border-b border-slate-100 pb-4">
        <h1 className="text-xl font-semibold text-slate-900">
          Complete Your Hemoflow Registration
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Signed in with verified email{" "}
          <span className="font-mono font-medium text-slate-700">
            {verifiedEmail ?? "from Clerk"}
          </span>
          . Select your single account role below (BR-01).
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      ) : null}

      <div className="space-y-2.5">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
          Account Type
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          {ROLE_OPTIONS.map((option) => {
            const Icon = option.icon;
            const selected = role === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setRole(option.value)}
                className={cn(
                  "text-left rounded-xl border p-3.5 transition-all duration-150",
                  selected
                    ? "border-rose-600 bg-rose-50/70 ring-1 ring-rose-600"
                    : "border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300"
                )}
              >
                <Icon
                  className={cn(
                    "h-4.5 w-4.5",
                    selected ? "text-rose-700" : "text-slate-500"
                  )}
                />
                <p className="mt-2 text-xs font-semibold text-slate-900">
                  {option.title}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                  {option.subtitle}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className={isFacility ? "sm:col-span-1" : "sm:col-span-2"}>
          <label
            htmlFor="name"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            {isFacility ? "Administrator Full Name" : "Full Name"}
          </label>
          <input
            id="name"
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Dr. Sara Ahmed"
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-1 focus:ring-rose-600"
          />
        </div>

        {!isFacility ? (
          <div>
            <label
              htmlFor="bloodGroup"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Blood Group (Optional)
            </label>
            <select
              id="bloodGroup"
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-rose-600 focus:outline-none focus:ring-1 focus:ring-rose-600"
            >
              <option value="">Select later</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {BLOOD_GROUP_LABELS[bg]}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {isFacility ? (
          <>
            <div>
              <label
                htmlFor="facilityName"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Facility Name
              </label>
              <input
                id="facilityName"
                type="text"
                required
                minLength={3}
                value={facilityName}
                onChange={(e) => setFacilityName(e.target.value)}
                placeholder="e.g., Horizon Blood Centre"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-1 focus:ring-rose-600"
              />
            </div>

            <div>
              <label
                htmlFor="licenceNo"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Official Licence Number
              </label>
              <input
                id="licenceNo"
                type="text"
                required
                minLength={4}
                value={licenceNo}
                onChange={(e) => setLicenceNo(e.target.value)}
                placeholder="e.g., LIC-HBC-2026-009"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-1 focus:ring-rose-600"
              />
            </div>
          </>
        ) : null}

        <div>
          <label
            htmlFor="city"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            City {isFacility ? "" : "(Optional)"}
          </label>
          <input
            id="city"
            type="text"
            required={isFacility}
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="e.g., Gujrat"
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-1 focus:ring-rose-600"
          />
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="address"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Address {isFacility ? "" : "(Optional)"}
          </label>
          <input
            id="address"
            type="text"
            required={isFacility}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street / Sector / Road"
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-1 focus:ring-rose-600"
          />
        </div>
      </div>

      {isFacility ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 leading-relaxed">
          <strong>Pending Verification Notice (BR-03):</strong> New hospitals
          and blood banks start in <strong>Pending</strong> status and cannot add
          units or receive requests until a Platform Administrator verifies your
          licence number.
        </div>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-rose-700 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-rose-800 disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Creating Account...
          </>
        ) : (
          "Complete Registration"
        )}
      </button>
    </form>
  );
}
