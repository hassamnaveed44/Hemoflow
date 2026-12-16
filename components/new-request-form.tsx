"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import type { BloodComponent, BloodGroup, FacilityType, Urgency } from "@prisma/client";
import { BLOOD_GROUP_LABELS, COMPONENT_LABELS } from "@/lib/utils";
import { BLOOD_COMPONENTS } from "@/lib/validators/inventory";
import { BLOOD_GROUPS } from "@/lib/validators/registration";
import { URGENCY_LEVELS } from "@/lib/validators/requests";

export interface TargetFacilityOption {
  id: string;
  name: string;
  type: FacilityType;
  city: string;
  address: string;
}

export function NewRequestForm({
  facilities,
  redirectPrefix,
  isInterFacility = false,
}: {
  facilities: TargetFacilityOption[];
  redirectPrefix: string;
  isInterFacility?: boolean;
}) {
  const router = useRouter();
  const [facilityId, setFacilityId] = useState(facilities[0]?.id ?? "");
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>("O_NEGATIVE");
  const [component, setComponent] = useState<BloodComponent>("PACKED_RED_CELLS");
  const [unitsRequired, setUnitsRequired] = useState(2);
  const [urgency, setUrgency] = useState<Urgency>("CRITICAL");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          facilityId,
          bloodGroup,
          component,
          unitsRequired,
          urgency,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const fieldErrors = data.details?.fieldErrors as
          | Record<string, string[] | undefined>
          | undefined;
        const firstFieldMsg = fieldErrors
          ? Object.values(fieldErrors).flat().find(Boolean)
          : null;
        setError(firstFieldMsg ?? data.error ?? "Unable to submit request.");
        setSubmitting(false);
        return;
      }

      router.push(`${redirectPrefix}/${data.request.id}`);
      router.refresh();
    } catch {
      setError("Network error while submitting blood request.");
      setSubmitting(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12 items-start">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5"
      >
        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            {error}
          </div>
        ) : null}

        {facilities.length === 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            No other verified facilities are currently available to receive
            requests.
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor="req-facility"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Target Verified Facility{" "}
              {isInterFacility ? "(Excludes your own facility · BR-24)" : ""}
            </label>
            <select
              id="req-facility"
              required
              value={facilityId}
              onChange={(e) => setFacilityId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-600 focus:outline-none focus:ring-1 focus:ring-rose-600"
            >
              {facilities.map((fac) => (
                <option key={fac.id} value={fac.id}>
                  {fac.name} (
                  {fac.type === "BLOOD_BANK" ? "Blood Bank" : "Hospital"} ·{" "}
                  {fac.city})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="req-group"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Blood Group (Exact Match · BR-18)
            </label>
            <select
              id="req-group"
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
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
              htmlFor="req-component"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Blood Component
            </label>
            <select
              id="req-component"
              value={component}
              onChange={(e) =>
                setComponent(e.target.value as BloodComponent)
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
            >
              {BLOOD_COMPONENTS.map((c) => (
                <option key={c} value={c}>
                  {COMPONENT_LABELS[c]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="req-units"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Units Required (1–20)
            </label>
            <input
              id="req-units"
              type="number"
              min={1}
              max={20}
              required
              value={unitsRequired}
              onChange={(e) =>
                setUnitsRequired(Math.max(1, Number(e.target.value) || 1))
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="req-urgency"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Urgency Level
            </label>
            <select
              id="req-urgency"
              value={urgency}
              onChange={(e) => setUrgency(e.target.value as Urgency)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
            >
              {URGENCY_LEVELS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || facilities.length === 0}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-rose-700 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-rose-800 disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Submitting Request...
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              Submit Blood Request
            </>
          )}
        </button>
      </form>

      <aside className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3.5">
        <h2 className="text-sm font-semibold text-slate-900">
          What happens next?
        </h2>
        <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
            <span>
              The target facility administrator receives an immediate in-app
              alert (**BR-29**).
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
            <span>
              When accepted, matching non-expired units are reserved atomically,
              earliest expiry first (**BR-12, BR-20**).
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
            <span>
              Qualified facility staff perform final crossmatching and issue
              reserved units (**BR-18, BR-23**).
            </span>
          </li>
        </ul>
      </aside>
    </div>
  );
}
