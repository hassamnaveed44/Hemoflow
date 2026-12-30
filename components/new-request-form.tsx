"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  Loader2,
  MapPin,
  Radio,
  Send,
} from "lucide-react";
import type {
  BloodComponent,
  BloodGroup,
  FacilityType,
  Urgency,
} from "@prisma/client";
import {
  LocationPicker,
  type LocationValue,
} from "@/components/location-picker";
import {
  DEFAULT_SEARCH_RADIUS_KM,
  SEARCH_RADIUS_OPTIONS,
} from "@/lib/config/locations";
import { BLOOD_GROUP_LABELS, cn, COMPONENT_LABELS } from "@/lib/utils";
import { BLOOD_COMPONENTS } from "@/lib/validators/inventory";
import { BLOOD_GROUPS } from "@/lib/validators/registration";
import { URGENCY_LEVELS } from "@/lib/validators/requests";

export interface TargetFacilityOption {
  id: string;
  name: string;
  type: FacilityType;
  city: string;
  address: string;
  distanceKm: number | null;
}

export function NewRequestForm({
  initialFacilities,
  initialLocation,
  redirectPrefix,
  isInterFacility = false,
}: {
  initialFacilities: TargetFacilityOption[];
  initialLocation: LocationValue;
  redirectPrefix: string;
  isInterFacility?: boolean;
}) {
  const router = useRouter();
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>("O_NEGATIVE");
  const [component, setComponent] =
    useState<BloodComponent>("PACKED_RED_CELLS");
  const [unitsRequired, setUnitsRequired] = useState(2);
  const [urgency, setUrgency] = useState<Urgency>("CRITICAL");
  const [searchRadiusKm, setSearchRadiusKm] = useState<number>(
    DEFAULT_SEARCH_RADIUS_KM
  );
  const [location, setLocation] = useState<LocationValue>(initialLocation);
  const [editLocation, setEditLocation] = useState(
    !initialLocation.latitude || !initialLocation.longitude
  );

  const [nearbyFacilities, setNearbyFacilities] =
    useState<TargetFacilityOption[]>(initialFacilities);
  const [loadingNearby, setLoadingNearby] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const lat = Number(location.latitude);
    const lng = Number(location.longitude);
    const hasCoords =
      location.latitude.trim() !== "" &&
      location.longitude.trim() !== "" &&
      Number.isFinite(lat) &&
      Number.isFinite(lng);

    if (!hasCoords) {
      return;
    }

    const timer = setTimeout(async () => {
      setLoadingNearby(true);
      try {
        const params = new URLSearchParams({
          radiusKm: String(searchRadiusKm),
          lat: String(lat),
          lng: String(lng),
        });
        const res = await fetch(`/api/facilities?${params.toString()}`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          setNearbyFacilities(data.facilities ?? []);
        }
      } finally {
        if (!cancelled) setLoadingNearby(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchRadiusKm, location.latitude, location.longitude]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const lat = Number(location.latitude);
    const lng = Number(location.longitude);
    const hasCoords =
      location.latitude.trim() !== "" &&
      location.longitude.trim() !== "" &&
      Number.isFinite(lat) &&
      Number.isFinite(lng);

    if (!hasCoords) {
      setError(
        "Location coordinates are required to find nearby verified facilities."
      );
      setEditLocation(true);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bloodGroup,
          component,
          unitsRequired,
          urgency,
          searchRadiusKm,
          latitude: lat,
          longitude: lng,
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
        className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5"
      >
        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            {error}
          </div>
        ) : null}

        <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 flex items-start gap-2.5 text-xs text-teal-900">
          <Radio className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
          <span>
            <strong>Nearby Broadcast Mode:</strong> Your request goes
            simultaneously to all verified facilities within{" "}
            <strong>{searchRadiusKm} km</strong>
            {isInterFacility ? " (excluding your own facility · BR-24)" : ""}.
            If more than one facility accepts, the nearest facility takes
            priority.
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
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

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Nearby Search Radius
            </label>
            <div className="grid grid-cols-4 gap-2">
              {SEARCH_RADIUS_OPTIONS.map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() => setSearchRadiusKm(km)}
                  className={cn(
                    "rounded-lg border py-2 text-xs font-medium transition-colors",
                    searchRadiusKm === km
                      ? "border-rose-700 bg-rose-50 text-rose-800"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  )}
                >
                  {km} km
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
              <MapPin className="h-3.5 w-3.5 text-rose-700" />
              Requester Location:{" "}
              <span className="text-slate-900">
                {location.city || "Not set"}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setEditLocation((v) => !v)}
              className="font-medium text-rose-700 hover:underline"
            >
              {editLocation ? "Hide location editor" : "Change request location"}
            </button>
          </div>

          {editLocation ? (
            <LocationPicker
              value={location}
              onChange={setLocation}
              required
            />
          ) : null}
        </div>

        <button
          type="submit"
          disabled={submitting || nearbyFacilities.length === 0}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-rose-700 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-rose-800 disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Broadcasting to Nearby Facilities...
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              Broadcast to {nearbyFacilities.length} Nearby Facility(ies)
            </>
          )}
        </button>
      </form>

      <aside className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Nearby Verified Facilities ({nearbyFacilities.length})
            </h2>
            <p className="text-[11px] text-slate-500">
              Within {searchRadiusKm} km · sorted nearest first
            </p>
          </div>
          {loadingNearby ? (
            <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
          ) : null}
        </div>

        {nearbyFacilities.length === 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            No verified facilities found within {searchRadiusKm} km. Try
            selecting a wider search radius (e.g., 100 km) or updating your
            location.
          </div>
        ) : (
          <ul className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {nearbyFacilities.map((fac) => (
              <li
                key={fac.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 flex items-center gap-1.5 truncate">
                    <Building2 className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    <span className="truncate">{fac.name}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {fac.type === "BLOOD_BANK" ? "Blood Bank" : "Hospital"} ·{" "}
                    {fac.city}
                  </p>
                </div>
                <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-teal-800 shrink-0">
                  {fac.distanceKm !== null ? `${fac.distanceKm} km` : "—"}
                </span>
              </li>
            ))}
          </ul>
        )}

        <ul className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600 leading-relaxed">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
            <span>
              All listed facilities receive an instant in-app alert (BR-29).
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
            <span>
              If multiple facilities accept, the nearest facility is
              automatically prioritized and earlier reservations are released
              safely.
            </span>
          </li>
        </ul>
      </aside>
    </div>
  );
}
