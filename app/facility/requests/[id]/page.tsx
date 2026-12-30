import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { FacilityRequestDetailClient } from "@/components/facility-request-detail-client";
import { PortalShell } from "@/components/portal-shell";
import {
  RequestProgressStepper,
  RequestStatusBadge,
  UrgencyBadge,
} from "@/components/request-badges";
import { requirePortalActor } from "@/lib/auth";
import { FACILITY_ADMIN_ROLES } from "@/lib/rbac";
import { getRequestDetailsForActor } from "@/lib/services/request.service";
import { BLOOD_GROUP_LABELS, COMPONENT_LABELS } from "@/lib/utils";
import { ServiceError } from "@/lib/validators/admin";

export default async function FacilityRequestDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requirePortalActor(FACILITY_ADMIN_ROLES);
  const facility = actor.facility;
  const facilityTypeLabel =
    facility?.type === "BLOOD_BANK" ? "Blood Bank" : "Hospital";

  const { id } = await params;

  let detail;
  try {
    detail = await getRequestDetailsForActor(actor, id);
  } catch (error) {
    if (error instanceof ServiceError) {
      if (error.code === "REQUEST_NOT_FOUND") notFound();
      if (error.code === "FORBIDDEN_OWNERSHIP") redirect("/facility/requests");
    }
    throw error;
  }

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
        <div className="border-b border-slate-200 pb-5 space-y-2">
          <Link
            href="/facility/requests"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Requests Queue
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 font-mono">
              {detail.requestCode}
            </h1>
            <UrgencyBadge urgency={detail.urgency} />
            <RequestStatusBadge status={detail.status} />
          </div>
          <p className="text-xs text-slate-500">
            Requested by {detail.requester.name} ·{" "}
            {detail.myTarget
              ? `Distance from your facility: ${detail.myTarget.distanceKm} km`
              : detail.facility
                ? `Assigned to ${detail.facility.name}`
                : `Broadcast (${detail.targets.length} nearby facilities)`}
          </p>
        </div>

        <RequestProgressStepper status={detail.status} />

        {detail.status === "REJECTED" && detail.reason ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-xs text-rose-900">
            <strong>Rejection Reason:</strong> {detail.reason}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Blood Group &amp; Component
            </p>
            <p className="mt-1.5 text-sm font-semibold text-rose-700">
              {BLOOD_GROUP_LABELS[detail.bloodGroup]} ·{" "}
              {COMPONENT_LABELS[detail.component]}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Units Required
            </p>
            <p className="mt-1.5 text-lg font-bold text-slate-900">
              {detail.unitsRequired} unit(s)
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              {detail.facility ? "Currently Assigned" : "Search Radius"}
            </p>
            <p className="mt-1.5 text-sm font-semibold text-slate-900">
              {detail.facility
                ? `${detail.facility.name}${detail.assignedDistanceKm !== null ? ` (${detail.assignedDistanceKm} km)` : ""}`
                : `${detail.searchRadiusKm} km (${detail.targets.length} notified)`}
            </p>
          </div>
        </div>

        <FacilityRequestDetailClient
          requestId={detail.id}
          status={detail.status}
          unitsRequired={detail.unitsRequired}
          isAssignedFacilityAdmin={detail.isAssignedFacilityAdmin}
          canAccept={detail.canAccept}
          canCloserTakeOver={detail.canCloserTakeOver}
          canDecline={detail.canDecline}
          assignedFacilityName={detail.facility?.name ?? null}
          assignedDistanceKm={detail.assignedDistanceKm}
          myDistanceKm={detail.myTarget?.distanceKm ?? null}
          totalEligibleStock={detail.totalEligibleStock}
          fefoPreviewUnits={detail.fefoPreviewUnits.map((u) => ({
            ...u,
            expiryDate: u.expiryDate.toISOString(),
          }))}
          reservedUnits={detail.reservedUnits.map((u) => ({
            ...u,
            expiryDate: u.expiryDate.toISOString(),
          }))}
        />

        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">
              Request Audit Timeline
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
