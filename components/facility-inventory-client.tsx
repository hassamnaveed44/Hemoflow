"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Search, X } from "lucide-react";
import type { BloodComponent, BloodGroup, UnitStatus } from "@prisma/client";
import {
  COMPONENT_CONFIG,
  computeDefaultExpiryDate,
  type ExpirySeverity,
} from "@/lib/config/clinical";
import { BLOOD_GROUP_LABELS, cn, COMPONENT_LABELS } from "@/lib/utils";
import {
  BLOOD_COMPONENTS,
  MANUAL_UNIT_TRANSITIONS,
  UNIT_STATUSES,
} from "@/lib/validators/inventory";
import { BLOOD_GROUPS } from "@/lib/validators/registration";

export interface FacilityUnitRow {
  id: string;
  unitCode: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  collectionDate: string;
  expiryDate: string;
  status: UnitStatus;
  request: {
    id: string;
    requestCode: string;
  } | null;
  expirySeverity: ExpirySeverity;
}

function toDateInputValue(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function expiryBadgeStyles(color: ExpirySeverity["color"]) {
  switch (color) {
    case "RED":
      return {
        pill: "bg-rose-50 text-rose-800 border-rose-200",
        dot: "bg-rose-600",
      };
    case "AMBER":
      return {
        pill: "bg-amber-50 text-amber-800 border-amber-200",
        dot: "bg-amber-500",
      };
    case "GREEN":
      return {
        pill: "bg-teal-50 text-teal-800 border-teal-200",
        dot: "bg-teal-600",
      };
    default:
      return {
        pill: "bg-slate-100 text-slate-600 border-slate-200",
        dot: "bg-slate-400",
      };
  }
}

function transitionButtonLabel(nextStatus: UnitStatus): string {
  switch (nextStatus) {
    case "STORED":
      return "Mark Stored";
    case "EXPIRED":
      return "Mark Expired";
    case "DISCARDED":
      return "Discard";
    case "USED":
      return "Mark Used";
    default:
      return nextStatus;
  }
}

export function FacilityInventoryClient({
  initialUnits,
}: {
  initialUnits: FacilityUnitRow[];
}) {
  const router = useRouter();
  const [units, setUnits] = useState(initialUnits);
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [componentFilter, setComponentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [busyUnitId, setBusyUnitId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add-unit dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [unitCode, setUnitCode] = useState("");
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>("O_POSITIVE");
  const [component, setComponent] = useState<BloodComponent>("PACKED_RED_CELLS");
  const todayStr = toDateInputValue(new Date());
  const [collectionDate, setCollectionDate] = useState(todayStr);
  const [expiryDate, setExpiryDate] = useState(() =>
    toDateInputValue(computeDefaultExpiryDate("PACKED_RED_CELLS", new Date()))
  );
  const [initialStatus, setInitialStatus] = useState<"STORED" | "COLLECTED">(
    "STORED"
  );
  const [submitting, setSubmitting] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  function syncDefaultExpiry(nextComp: BloodComponent, nextCollection: string) {
    const parsed = new Date(`${nextCollection}T00:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime())) {
      setExpiryDate(
        toDateInputValue(computeDefaultExpiryDate(nextComp, parsed))
      );
    }
  }

  const filteredUnits = units.filter((u) => {
    if (groupFilter && u.bloodGroup !== groupFilter) return false;
    if (componentFilter && u.component !== componentFilter) return false;
    if (statusFilter && u.status !== statusFilter) return false;
    if (
      search.trim() &&
      !u.unitCode.toLowerCase().includes(search.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  async function handleAddUnit(e: React.FormEvent) {
    e.preventDefault();
    setDialogError(null);

    if (expiryDate <= collectionDate) {
      setDialogError(
        "Expiry date must be strictly after collection date (BR-08)."
      );
      return;
    }

    if (unitCode.trim().length > 0 && unitCode.trim().length < 3) {
      setDialogError(
        "Unit code must be at least 3 characters, or leave blank to auto-generate."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/units", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(unitCode.trim() ? { unitCode: unitCode.trim() } : {}),
          bloodGroup,
          component,
          collectionDate: `${collectionDate}T00:00:00.000Z`,
          expiryDate: `${expiryDate}T00:00:00.000Z`,
          status: initialStatus,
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
        setDialogError(firstFieldMsg ?? data.error ?? "Unable to add blood unit.");
        setSubmitting(false);
        return;
      }

      const added: FacilityUnitRow = {
        ...data.unit,
        request: null,
      };
      setUnits((prev) =>
        [added, ...prev].sort((a, b) =>
          a.expiryDate.localeCompare(b.expiryDate)
        )
      );
      setDialogOpen(false);
      setUnitCode("");
      router.refresh();
    } catch {
      setDialogError("Network error while adding blood unit.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTransition(unitId: string, nextStatus: UnitStatus) {
    setError(null);
    setBusyUnitId(unitId);
    try {
      const res = await fetch(`/api/units/${unitId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to update unit lifecycle state.");
        setBusyUnitId(null);
        return;
      }

      setUnits((prev) =>
        prev.map((u) =>
          u.id === unitId
            ? {
                ...u,
                status: data.unit.status,
                expirySeverity: data.unit.expirySeverity,
              }
            : u
        )
      );
      router.refresh();
    } catch {
      setError("Network error while updating unit status.");
    } finally {
      setBusyUnitId(null);
    }
  }

  return (
    <div className="space-y-5">
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      ) : null}

      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[180px] flex-1 max-w-xs">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search unit code..."
              className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs text-slate-900"
            />
          </div>

          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            aria-label="Filter by blood group"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
          >
            <option value="">All Groups</option>
            {BLOOD_GROUPS.map((g) => (
              <option key={g} value={g}>
                {BLOOD_GROUP_LABELS[g]}
              </option>
            ))}
          </select>

          <select
            value={componentFilter}
            onChange={(e) => setComponentFilter(e.target.value)}
            aria-label="Filter by component"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
          >
            <option value="">All Components</option>
            {BLOOD_COMPONENTS.map((c) => (
              <option key={c} value={c}>
                {COMPONENT_LABELS[c]}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by unit status"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
          >
            <option value="">All Statuses</option>
            {UNIT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            setDialogError(null);
            setDialogOpen(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-rose-800 shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add Blood Unit
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        {filteredUnits.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No blood units match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-medium">Unit Code</th>
                  <th className="px-5 py-3 font-medium">Blood Group</th>
                  <th className="px-5 py-3 font-medium">Component</th>
                  <th className="px-5 py-3 font-medium">Collected</th>
                  <th className="px-5 py-3 font-medium">Expiry &amp; Alert</th>
                  <th className="px-5 py-3 font-medium">Lifecycle</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUnits.map((unit) => {
                  const styles = expiryBadgeStyles(unit.expirySeverity.color);
                  const nextStates = MANUAL_UNIT_TRANSITIONS[unit.status];
                  const isBusy = busyUnitId === unit.id;

                  return (
                    <tr key={unit.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono font-medium text-slate-900">
                        {unit.unitCode}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 font-bold text-rose-800">
                          {BLOOD_GROUP_LABELS[unit.bloodGroup]}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">
                        {COMPONENT_LABELS[unit.component]}
                      </td>
                      <td className="px-5 py-3.5 text-slate-500">
                        {unit.collectionDate.slice(0, 10)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-col gap-1">
                          <span className="text-slate-700">
                            {unit.expiryDate.slice(0, 10)}
                          </span>
                          <span
                            className={cn(
                              "inline-flex w-fit items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                              styles.pill
                            )}
                          >
                            <span
                              className={cn(
                                "h-1.5 w-1.5 rounded-full",
                                styles.dot
                              )}
                            />
                            {unit.expirySeverity.label}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-800">
                          {unit.status}
                        </span>
                        {unit.request ? (
                          <p className="mt-1 text-[10px] text-teal-700 font-mono">
                            Req: {unit.request.requestCode}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {nextStates.length === 0 ? (
                          <span className="text-[11px] text-slate-400">
                            Terminal
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {nextStates.map((next) => (
                              <button
                                key={next}
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleTransition(unit.id, next)}
                                className={cn(
                                  "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-50",
                                  next === "DISCARDED"
                                    ? "border border-rose-200 text-rose-700 hover:bg-rose-50"
                                    : next === "EXPIRED"
                                      ? "border border-amber-200 text-amber-800 hover:bg-amber-50"
                                      : "bg-slate-900 text-white hover:bg-slate-800"
                                )}
                              >
                                {isBusy ? "..." : transitionButtonLabel(next)}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {dialogOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-[1px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-unit-title"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-5 animate-fade-slide">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2
                  id="add-unit-title"
                  className="text-base font-semibold text-slate-900"
                >
                  Add Blood Unit
                </h2>
                <p className="text-xs text-slate-500">
                  Expiry auto-fills from component shelf life and remains editable
                  (BR-08, BR-09).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDialogOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {dialogError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                {dialogError}
              </div>
            ) : null}

            <form onSubmit={handleAddUnit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="unit-group"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Blood Group
                  </label>
                  <select
                    id="unit-group"
                    value={bloodGroup}
                    onChange={(e) =>
                      setBloodGroup(e.target.value as BloodGroup)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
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
                    htmlFor="unit-component"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Component
                  </label>
                  <select
                    id="unit-component"
                    value={component}
                    onChange={(e) => {
                      const nextComp = e.target.value as BloodComponent;
                      setComponent(nextComp);
                      syncDefaultExpiry(nextComp, collectionDate);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    {BLOOD_COMPONENTS.map((c) => (
                      <option key={c} value={c}>
                        {COMPONENT_LABELS[c]} (
                        {COMPONENT_CONFIG[c].defaultShelfLifeDays}d)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="unit-collected"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Collection Date
                  </label>
                  <input
                    id="unit-collected"
                    type="date"
                    required
                    value={collectionDate}
                    onChange={(e) => {
                      setCollectionDate(e.target.value);
                      syncDefaultExpiry(component, e.target.value);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label
                    htmlFor="unit-expiry"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Expiry Date
                  </label>
                  <input
                    id="unit-expiry"
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label
                    htmlFor="unit-status"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Initial Status
                  </label>
                  <select
                    id="unit-status"
                    value={initialStatus}
                    onChange={(e) =>
                      setInitialStatus(
                        e.target.value as "STORED" | "COLLECTED"
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="STORED">STORED (Ready for Stock)</option>
                    <option value="COLLECTED">COLLECTED (In Processing)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="unit-code"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Unit Code (Optional)
                  </label>
                  <input
                    id="unit-code"
                    type="text"
                    minLength={3}
                    maxLength={40}
                    value={unitCode}
                    onChange={(e) => setUnitCode(e.target.value)}
                    placeholder="Auto-generated if blank (min 3 chars)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDialogOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-medium text-white hover:bg-rose-800 disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : null}
                  Save Unit
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
