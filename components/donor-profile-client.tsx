"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  ShieldOff,
  XCircle,
} from "lucide-react";
import type { BloodGroup } from "@prisma/client";
import { BLOOD_GROUP_LABELS, cn } from "@/lib/utils";
import {
  evaluateDonorEligibility,
  type EligibilityEvaluation,
} from "@/lib/validators/donor";
import { BLOOD_GROUPS } from "@/lib/validators/registration";

export interface DonorProfileSerialized {
  id: string;
  bloodGroup: BloodGroup;
  weightKg: number | null;
  dateOfBirth: string | null;
  lastDonationDate: string | null;
  city: string | null;
  address: string | null;
}

export interface ConsentRecordSerialized {
  id: string;
  grantedAt: string;
  withdrawnAt: string | null;
}

export function DonorProfileClient({
  initialName,
  email,
  initialProfile,
  initialActiveConsent,
  initialConsentHistory,
}: {
  initialName: string;
  email: string;
  initialProfile: DonorProfileSerialized | null;
  initialActiveConsent: ConsentRecordSerialized | null;
  initialConsentHistory: ConsentRecordSerialized[];
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>(
    initialProfile?.bloodGroup ?? "O_POSITIVE"
  );
  const [weightKg, setWeightKg] = useState(
    initialProfile?.weightKg ? String(initialProfile.weightKg) : ""
  );
  const [dateOfBirth, setDateOfBirth] = useState(
    initialProfile?.dateOfBirth ? initialProfile.dateOfBirth.slice(0, 10) : ""
  );
  const [lastDonationDate, setLastDonationDate] = useState(
    initialProfile?.lastDonationDate
      ? initialProfile.lastDonationDate.slice(0, 10)
      : ""
  );
  const [city, setCity] = useState(initialProfile?.city ?? "");
  const [address, setAddress] = useState(initialProfile?.address ?? "");

  const [hasSavedProfile, setHasSavedProfile] = useState(Boolean(initialProfile));
  const [hasActiveConsent, setHasActiveConsent] = useState(
    Boolean(initialActiveConsent)
  );
  const [consentHistory, setConsentHistory] = useState(initialConsentHistory);

  const [saving, setSaving] = useState(false);
  const [togglingConsent, setTogglingConsent] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Live eligibility preview as user updates weight, DOB, or last donation date (BR-26)
  const liveEligibility: EligibilityEvaluation = useMemo(() => {
    const parsedWeight = Number(weightKg);
    const parsedDob = dateOfBirth ? new Date(`${dateOfBirth}T00:00:00.000Z`) : null;
    const parsedLast = lastDonationDate
      ? new Date(`${lastDonationDate}T00:00:00.000Z`)
      : null;

    return evaluateDonorEligibility({
      weightKg:
        weightKg.trim() !== "" && Number.isFinite(parsedWeight)
          ? parsedWeight
          : null,
      dateOfBirth:
        parsedDob && !Number.isNaN(parsedDob.getTime()) ? parsedDob : null,
      lastDonationDate:
        parsedLast && !Number.isNaN(parsedLast.getTime()) ? parsedLast : null,
    });
  }, [weightKg, dateOfBirth, lastDonationDate]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSaving(true);

    try {
      if (name.trim() !== initialName) {
        const meRes = await fetch("/api/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim() }),
        });
        if (!meRes.ok) {
          const meErr = await meRes.json();
          setError(meErr.error ?? "Unable to update display name.");
          setSaving(false);
          return;
        }
      }

      const donorRes = await fetch("/api/donor", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bloodGroup,
          weightKg: weightKg.trim() === "" ? null : Number(weightKg),
          dateOfBirth: dateOfBirth || null,
          lastDonationDate: lastDonationDate || null,
          city: city.trim() || null,
          address: address.trim() || null,
        }),
      });

      const donorData = await donorRes.json();
      if (!donorRes.ok) {
        const fieldErrors = donorData.details?.fieldErrors as
          | Record<string, string[] | undefined>
          | undefined;
        const firstFieldMsg = fieldErrors
          ? Object.values(fieldErrors).flat().find(Boolean)
          : null;
        setError(
          firstFieldMsg ?? donorData.error ?? "Unable to save donor profile."
        );
        setSaving(false);
        return;
      }

      setHasSavedProfile(true);
      setFeedback("Profile and preliminary eligibility record saved.");
      router.refresh();
    } catch {
      setError("Network error while saving donor profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConsentAction(action: "GRANT" | "WITHDRAW") {
    setError(null);
    setFeedback(null);
    setTogglingConsent(true);

    try {
      const res = await fetch("/api/donor/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to update consent status.");
        setTogglingConsent(false);
        return;
      }

      setHasActiveConsent(Boolean(data.hasActiveConsent));
      if (action === "GRANT" && data.activeConsent) {
        setConsentHistory((prev) => [
          {
            id: data.activeConsent.id,
            grantedAt: data.activeConsent.grantedAt,
            withdrawnAt: null,
          },
          ...prev.filter((c) => c.id !== data.activeConsent.id),
        ]);
        setFeedback("Donor contact consent granted.");
      } else {
        setConsentHistory((prev) =>
          prev.map((c) =>
            c.withdrawnAt === null
              ? { ...c, withdrawnAt: new Date().toISOString() }
              : c
          )
        );
        setFeedback("Contact consent withdrawn immediately (BR-25).");
      }
      router.refresh();
    } catch {
      setError("Network error while updating consent.");
    } finally {
      setTogglingConsent(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12 items-start">
      <form
        onSubmit={handleSaveProfile}
        className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5"
      >
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-base font-semibold text-slate-900">
            Personal &amp; Donor Details
          </h2>
          <p className="text-xs text-slate-500">
            Email: <span className="font-mono text-slate-700">{email}</span>
          </p>
        </div>

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            {error}
          </div>
        ) : null}

        {feedback ? (
          <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-xs text-teal-800">
            {feedback}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor="donor-name"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Full Name
            </label>
            <input
              id="donor-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="donor-group"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Blood Group
            </label>
            <select
              id="donor-group"
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
            >
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {BLOOD_GROUP_LABELS[g]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="donor-weight"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Weight (kg)
            </label>
            <input
              id="donor-weight"
              type="number"
              min={25}
              max={250}
              step="0.5"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder="e.g., 58"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="donor-dob"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Date of Birth
            </label>
            <input
              id="donor-dob"
              type="date"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="donor-last"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Last Donation Date (Optional)
            </label>
            <input
              id="donor-last"
              type="date"
              value={lastDonationDate}
              onChange={(e) => setLastDonationDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="donor-city"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              City
            </label>
            <input
              id="donor-city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g., Gujrat"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="donor-address"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Area / Address
            </label>
            <input
              id="donor-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g., Model Town, Gujrat"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-rose-700 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-rose-800 disabled:opacity-60"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving Donor Profile...
            </>
          ) : (
            "Save Profile & Update Eligibility"
          )}
        </button>
      </form>

      <div className="lg:col-span-5 space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Preliminary Eligibility (BR-26)
            </h2>
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                liveEligibility.status === "ELIGIBLE"
                  ? "bg-teal-50 text-teal-800 border-teal-200"
                  : liveEligibility.status === "NOT_ELIGIBLE"
                    ? "bg-rose-50 text-rose-800 border-rose-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
              )}
            >
              {liveEligibility.status === "ELIGIBLE"
                ? "Eligible (Preliminary)"
                : liveEligibility.status === "NOT_ELIGIBLE"
                  ? "Not Eligible"
                  : "Incomplete"}
            </span>
          </div>

          <ul className="space-y-3">
            {liveEligibility.checks.map((chk) => (
              <li key={chk.key} className="flex items-start gap-2.5 text-xs">
                {chk.passed === true ? (
                  <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
                ) : chk.passed === false ? (
                  <XCircle className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-semibold text-slate-900">{chk.label}</p>
                  <p className="text-[11px] text-slate-500">{chk.detail}</p>
                </div>
              </li>
            ))}
          </ul>

          <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600 leading-relaxed">
            {liveEligibility.disclaimer}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Donor Contact Consent (BR-25)
            </h2>
            {hasActiveConsent ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-medium text-teal-800">
                <ShieldCheck className="h-3 w-3" />
                Active
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                <ShieldOff className="h-3 w-3" />
                Inactive
              </span>
            )}
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Donor contact sharing requires explicit active consent. Withdrawing
            consent takes effect immediately and excludes you from donor lists
            (BR-25, BR-27).
          </p>

          {!hasSavedProfile ? (
            <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
              Save your donor profile on the left before granting contact
              consent.
            </p>
          ) : null}

          <div className="flex items-center gap-2.5">
            {hasActiveConsent ? (
              <button
                type="button"
                disabled={togglingConsent || !hasSavedProfile}
                onClick={() => void handleConsentAction("WITHDRAW")}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-rose-300 bg-white px-4 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50"
              >
                {togglingConsent ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldOff className="h-3.5 w-3.5" />
                )}
                Withdraw Consent Immediately
              </button>
            ) : (
              <button
                type="button"
                disabled={togglingConsent || !hasSavedProfile}
                onClick={() => void handleConsentAction("GRANT")}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-teal-800 disabled:opacity-50"
              >
                {togglingConsent ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                Grant Donor Contact Consent
              </button>
            )}
          </div>

          {consentHistory.length > 0 ? (
            <div className="border-t border-slate-100 pt-3 space-y-1.5">
              <p className="text-[11px] font-medium text-slate-500">
                Recent Consent History
              </p>
              {consentHistory.slice(0, 3).map((rec) => (
                <div
                  key={rec.id}
                  className="flex items-center justify-between text-[11px] text-slate-500"
                >
                  <span>Granted {rec.grantedAt.slice(0, 10)}</span>
                  <span>
                    {rec.withdrawnAt
                      ? `Withdrawn ${rec.withdrawnAt.slice(0, 10)}`
                      : "Active"}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
