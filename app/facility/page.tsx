import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Droplets,
  PackageCheck,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { requirePortalActor } from "@/lib/auth";
import { FACILITY_ADMIN_ROLES } from "@/lib/rbac";
import { getFacilityStockSummary } from "@/lib/services/inventory.service";
import { BLOOD_GROUP_LABELS, cn, COMPONENT_LABELS } from "@/lib/utils";

function severityBadgeClass(color: "RED" | "AMBER" | "GREEN" | "NEUTRAL") {
  switch (color) {
    case "RED":
      return "bg-rose-50 text-rose-800 border-rose-200";
    case "AMBER":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "GREEN":
      return "bg-teal-50 text-teal-800 border-teal-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

export default async function FacilityPortalPage() {
  const actor = await requirePortalActor(FACILITY_ADMIN_ROLES);
  const facility = actor.facility;

  const facilityTypeLabel =
    facility?.type === "BLOOD_BANK" ? "Blood Bank" : "Hospital";

  const isVerified = facility?.verificationStatus === "VERIFIED";
  const stock = isVerified ? await getFacilityStockSummary(actor) : null;

  return (
    <PortalShell
      actorName={actor.name}
      actorEmail={actor.email}
      role={actor.role}
      facilityBadge={
        facility ? `${facility.name} (${facilityTypeLabel})` : null
      }
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {facility?.name ?? "Facility Portal"}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {facilityTypeLabel} Administrator · Licence{" "}
              <span className="font-mono text-slate-800">
                {facility?.licenceNo ?? "Unassigned"}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isVerified ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-medium text-teal-800">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verified Facility
                </span>
                <Link
                  href="/facility/inventory"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-rose-800"
                >
                  Manage Inventory
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            ) : facility?.verificationStatus === "REJECTED" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-xs font-medium text-rose-800">
                <XCircle className="h-3.5 w-3.5" />
                Verification Rejected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-medium text-amber-800">
                <AlertTriangle className="h-3.5 w-3.5" />
                Pending Verification
              </span>
            )}
          </div>
        </div>

        {!isVerified || !stock ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold">
                  Operational Actions Locked Until Platform Approval (BR-03)
                </h2>
                <p className="text-xs text-amber-900 leading-relaxed">
                  {facility?.verificationStatus === "REJECTED"
                    ? `Verification was rejected${facility.rejectionReason ? `: ${facility.rejectionReason}` : "."}`
                    : "Your facility is currently in Pending status. Until a Platform Administrator approves your licence, this facility cannot add blood units, receive incoming requests, or raise requests to other facilities."}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Usable Stock
                </p>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {stock.totalUsableUnits}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Stored, non-expired units
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Expiring Watchlist
                </p>
                <p className="mt-2 text-3xl font-bold text-amber-700">
                  {stock.expiringSoonCount}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Red / Amber threshold units
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Reserved Units
                </p>
                <p className="mt-2 text-3xl font-bold text-teal-700">
                  {stock.totalReservedUnits}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Allocated to accepted requests
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Low-Stock Groups
                </p>
                <p className="mt-2 text-3xl font-bold text-rose-700">
                  {stock.lowStockGroups.length}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Below {stock.lowStockThreshold} usable units
                </p>
              </div>
            </div>

            {stock.lowStockGroups.length > 0 ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs text-rose-900">
                  <ShieldAlert className="h-4 w-4 text-rose-700 shrink-0" />
                  <span>
                    <strong>Low-Stock Alert (&lt; {stock.lowStockThreshold} units):</strong>{" "}
                    {stock.lowStockGroups
                      .map((g) => BLOOD_GROUP_LABELS[g])
                      .join(", ")}
                  </span>
                </div>
                <Link
                  href="/facility/inventory"
                  className="text-xs font-semibold text-rose-800 hover:underline"
                >
                  Add units →
                </Link>
              </div>
            ) : null}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Live Stock by Blood Group
                </h2>
                <span className="text-xs text-slate-500">
                  Derived directly from stored database units
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {stock.byBloodGroup.map((group) => (
                  <div
                    key={group.bloodGroup}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-slate-300"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-bold text-slate-900">
                        {BLOOD_GROUP_LABELS[group.bloodGroup]}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold border",
                          group.usableUnits === 0
                            ? "bg-rose-50 text-rose-800 border-rose-200"
                            : group.isLowStock
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-teal-50 text-teal-800 border-teal-200"
                        )}
                      >
                        {group.usableUnits === 0
                          ? "Out of Stock"
                          : group.isLowStock
                            ? "Low Stock"
                            : "Healthy"}
                      </span>
                    </div>

                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="text-2xl font-bold text-slate-900">
                        {group.usableUnits}
                      </span>
                      <span className="text-xs text-slate-500">usable</span>
                      {group.reservedUnits > 0 ? (
                        <span className="ml-auto text-[11px] font-medium text-teal-700">
                          {group.reservedUnits} reserved
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-slate-500">
                      <span>PRC: {group.byComponent.PACKED_RED_CELLS}</span>
                      <span>WB: {group.byComponent.WHOLE_BLOOD}</span>
                      <span>FFP: {group.byComponent.FRESH_FROZEN_PLASMA}</span>
                      <span>PLT: {group.byComponent.PLATELETS}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Droplets className="h-4 w-4 text-rose-700" />
                  <h2 className="text-sm font-semibold text-slate-900">
                    Expiry Watchlist (Earliest Expiry First)
                  </h2>
                </div>
                <Link
                  href="/facility/inventory"
                  className="text-xs font-medium text-rose-700 hover:underline"
                >
                  View all units →
                </Link>
              </div>

              {stock.expiringWatchlist.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                  <PackageCheck className="h-5 w-5 text-teal-600" />
                  <span>No units currently in Red or Amber expiry windows.</span>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-5 py-3 font-medium">Unit Code</th>
                        <th className="px-5 py-3 font-medium">Group</th>
                        <th className="px-5 py-3 font-medium">Component</th>
                        <th className="px-5 py-3 font-medium">Expiry Date</th>
                        <th className="px-5 py-3 font-medium">Expiry Alert</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stock.expiringWatchlist.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3 font-mono font-medium text-slate-900">
                            {item.unitCode}
                          </td>
                          <td className="px-5 py-3 font-semibold text-rose-700">
                            {BLOOD_GROUP_LABELS[item.bloodGroup]}
                          </td>
                          <td className="px-5 py-3 text-slate-700">
                            {COMPONENT_LABELS[item.component]}
                          </td>
                          <td className="px-5 py-3 text-slate-600">
                            {item.expiryDate.toISOString().slice(0, 10)}
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                                severityBadgeClass(item.severity.color)
                              )}
                            >
                              <span
                                className={cn(
                                  "h-1.5 w-1.5 rounded-full",
                                  item.severity.color === "RED"
                                    ? "bg-rose-600"
                                    : "bg-amber-500"
                                )}
                              />
                              {item.severity.label} (
                              {item.severity.daysRemaining <= 0
                                ? "0d"
                                : `${item.severity.daysRemaining}d`}
                              )
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </PortalShell>
  );
}
