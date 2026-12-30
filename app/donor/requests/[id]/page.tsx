import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import {
  RequestProgressStepper,
  RequestStatusBadge,
  UrgencyBadge,
} from "@/components/request-badges";
import { requirePortalActor } from "@/lib/auth";
import { getRequestDetailsForActor } from "@/lib/services/request.service";
import { BLOOD_GROUP_LABELS, cn, COMPONENT_LABELS } from "@/lib/utils";
import { ServiceError } from "@/lib/validators/admin";

export default async function DonorRequestStatusPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requirePortalActor(["INDIVIDUAL"]);
  const { id } = await params;

  let detail;
  try {
    detail = await getRequestDetailsForActor(actor, id);
  } catch (error) {
    if (error instanceof ServiceError) {
      if (error.code === "REQUEST_NOT_FOUND") notFound();
      if (error.code === "FORBIDDEN_OWNERSHIP") redirect("/donor");
    }
    throw error;
  }

  return (
    <PortalShell
      actorName={actor.name}
      actorEmail={actor.email}
      role={actor.role}
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="space-y-1">
            <Link
              href="/donor"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Dashboard
            </Link>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900 font-mono">
                {detail.requestCode}
              </h1>
              <UrgencyBadge urgency={detail.urgency} />
              <RequestStatusBadge status={detail.status} />
            </div>
          </div>
        </div>

        <RequestProgressStepper status={detail.status} />

        {detail.status === "REJECTED" && detail.reason ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-xs text-rose-900">
            <strong>Unavailable / Rejection Reason:</strong> {detail.reason}
          </div>
        ) : null}

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              {detail.facility ? "Assigned Facility" : "Broadcast Scope"}
            </p>
            {detail.facility ? (
              <>
                <p className="mt-1.5 text-sm font-semibold text-slate-900">
                  {detail.facility.name}
                </p>
                <p className="text-xs text-slate-500">
                  {detail.assignedDistanceKm !== null
                    ? `${detail.assignedDistanceKm} km away · `
                    : ""}
                  {detail.facility.city}
                </p>
              </>
            ) : (
              <>
                <p className="mt-1.5 text-sm font-semibold text-slate-900">
                  {detail.targets.length} Nearby Facility(ies)
                </p>
                <p className="text-xs text-slate-500">
                  Within {detail.searchRadiusKm} km radius
                </p>
              </>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Blood Group &amp; Component
            </p>
            <p className="mt-1.5 text-sm font-semibold text-rose-700">
              {BLOOD_GROUP_LABELS[detail.bloodGroup]} ·{" "}
              {COMPONENT_LABELS[detail.component]}
            </p>
            <p className="text-xs text-slate-500">Exact match (BR-18)</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Quantity
            </p>
            <p className="mt-1.5 text-lg font-bold text-slate-900">
              {detail.unitsRequired} unit(s)
            </p>
            <p className="text-xs text-slate-500">
              {detail.reservedUnitCount > 0
                ? `${detail.reservedUnitCount} unit(s) allocated`
                : "Awaiting reservation"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Submitted On
            </p>
            <p className="mt-1.5 text-sm font-semibold text-slate-900">
              {detail.createdAt.toISOString().slice(0, 10)}
            </p>
            <p className="text-xs text-slate-500">
              {detail.createdAt.toISOString().slice(11, 16)} UTC
            </p>
          </div>
        </div>

        {detail.targets.length > 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Nearby Facilities Notified ({detail.targets.length})
              </h2>
              <span className="text-xs text-slate-500">
                Sorted nearest first · closest acceptance wins
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {detail.targets.map((t) => (
                <div
                  key={t.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900">
                      {t.facilityName}
                    </span>
                    <span className="text-slate-500">
                      {" "}
                      · {t.city} ({t.distanceKm} km)
                    </span>
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-medium border",
                      t.status === "ACCEPTED"
                        ? "bg-teal-50 text-teal-800 border-teal-200"
                        : t.status === "DECLINED"
                          ? "bg-rose-50 text-rose-800 border-rose-200"
                          : t.status === "SUPERSEDED"
                            ? "bg-slate-100 text-slate-600 border-slate-200"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                    )}
                  >
                    {t.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">
              Request Activity Timeline
            </h2>
          </div>
          <div className="divide-y divide-slate-100">
            {detail.timeline.map((event) => (
              <div
                key={event.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-slate-900">
                    {event.action}
                  </span>
                  <span className="text-slate-500">
                    {" "}
                    · by {event.user?.name ?? "System"}
                  </span>
                </div>
                <span className="text-slate-400 font-mono">
                  {event.timestamp.toISOString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PortalShell>
  );
}
