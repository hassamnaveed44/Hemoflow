import Link from "next/link";
import { AlertTriangle, ArrowRight, Plus } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { RequestStatusBadge, UrgencyBadge } from "@/components/request-badges";
import { requirePortalActor } from "@/lib/auth";
import { FACILITY_ADMIN_ROLES } from "@/lib/rbac";
import { listRequestsForActor } from "@/lib/services/request.service";
import { BLOOD_GROUP_LABELS, COMPONENT_LABELS } from "@/lib/utils";

export default async function FacilityRequestsPage() {
  const actor = await requirePortalActor(FACILITY_ADMIN_ROLES);
  const facility = actor.facility;

  const facilityTypeLabel =
    facility?.type === "BLOOD_BANK" ? "Blood Bank" : "Hospital";
  const isVerified = facility?.verificationStatus === "VERIFIED";

  const [incoming, outgoing] = isVerified
    ? await Promise.all([
        listRequestsForActor(actor, "incoming"),
        listRequestsForActor(actor, "outgoing"),
      ])
    : [[], []];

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
              Facility Requests Queue
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Review nearby broadcast requests matching {facility?.name}, or
              track outgoing requests broadcast to partner facilities.
            </p>
          </div>
          {isVerified ? (
            <Link
              href="/facility/requests/new"
              className="inline-flex items-center gap-1.5 self-start rounded-lg bg-rose-700 px-4 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-rose-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Broadcast New Request
            </Link>
          ) : null}
        </div>

        {!isVerified ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold">
                  Requests Locked Until Verification (BR-03)
                </h2>
                <p className="text-xs text-amber-900 leading-relaxed">
                  Unverified facilities cannot receive or raise blood requests
                  until approved by a Platform Administrator.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Incoming Nearby Requests ({incoming.length})
                </h2>
                <span className="text-xs text-slate-500">
                  Closer facilities can claim ACCEPTED requests before fulfilment
                </span>
              </div>

              {incoming.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No incoming nearby requests right now.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-5 py-3 font-medium">Code</th>
                        <th className="px-5 py-3 font-medium">Requester</th>
                        <th className="px-5 py-3 font-medium">Distance</th>
                        <th className="px-5 py-3 font-medium">
                          Blood &amp; Units
                        </th>
                        <th className="px-5 py-3 font-medium">Urgency</th>
                        <th className="px-5 py-3 font-medium">Status</th>
                        <th className="px-5 py-3 font-medium text-right">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {incoming.map((req) => {
                        const myTarget = facility
                          ? req.targets.find(
                              (t) => t.facilityId === facility.id
                            )
                          : null;
                        const isCloserOverride =
                          req.status === "ACCEPTED" &&
                          facility &&
                          req.facilityId !== facility.id &&
                          myTarget &&
                          req.assignedDistanceKm !== null &&
                          myTarget.distanceKm < req.assignedDistanceKm;

                        return (
                          <tr key={req.id} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3.5 font-mono font-semibold text-slate-900">
                              {req.requestCode}
                            </td>
                            <td className="px-5 py-3.5 text-slate-700">
                              {req.requester.name}
                            </td>
                            <td className="px-5 py-3.5 font-mono text-teal-800">
                              {myTarget ? `${myTarget.distanceKm} km` : "—"}
                            </td>
                            <td className="px-5 py-3.5">
                              <span className="font-semibold text-rose-700">
                                {BLOOD_GROUP_LABELS[req.bloodGroup]}
                              </span>{" "}
                              · {COMPONENT_LABELS[req.component]} (
                              {req.unitsRequired})
                            </td>
                            <td className="px-5 py-3.5">
                              <UrgencyBadge urgency={req.urgency} />
                            </td>
                            <td className="px-5 py-3.5 space-y-1">
                              <RequestStatusBadge status={req.status} />
                              {isCloserOverride ? (
                                <p className="text-[10px] font-medium text-amber-800">
                                  You are closer than {req.assignedDistanceKm}{" "}
                                  km
                                </p>
                              ) : null}
                              {myTarget?.status === "DECLINED" ? (
                                <p className="text-[10px] text-slate-400">
                                  Declined by you
                                </p>
                              ) : null}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <Link
                                href={`/facility/requests/${req.id}`}
                                className="inline-flex items-center gap-1 font-medium text-rose-700 hover:underline"
                              >
                                Open
                                <ArrowRight className="h-3 w-3" />
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {outgoing.length > 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Outgoing Requests Raised by You ({outgoing.length})
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-5 py-3 font-medium">Code</th>
                        <th className="px-5 py-3 font-medium">
                          Target / Assigned
                        </th>
                        <th className="px-5 py-3 font-medium">
                          Blood &amp; Units
                        </th>
                        <th className="px-5 py-3 font-medium">Status</th>
                        <th className="px-5 py-3 font-medium text-right">
                          Track
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {outgoing.map((req) => (
                        <tr key={req.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3.5 font-mono font-semibold text-slate-900">
                            {req.requestCode}
                          </td>
                          <td className="px-5 py-3.5 text-slate-700">
                            {req.facility
                              ? `${req.facility.name}${req.assignedDistanceKm !== null ? ` (${req.assignedDistanceKm} km)` : ""}`
                              : `Broadcast (${req.targets.length} nearby · ${req.searchRadiusKm} km)`}
                          </td>
                          <td className="px-5 py-3.5">
                            <span className="font-semibold text-rose-700">
                              {BLOOD_GROUP_LABELS[req.bloodGroup]}
                            </span>{" "}
                            · {COMPONENT_LABELS[req.component]} (
                            {req.unitsRequired})
                          </td>
                          <td className="px-5 py-3.5">
                            <RequestStatusBadge status={req.status} />
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <Link
                              href={`/facility/requests/${req.id}`}
                              className="inline-flex items-center gap-1 font-medium text-rose-700 hover:underline"
                            >
                              View
                              <ArrowRight className="h-3 w-3" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </PortalShell>
  );
}
