import { AlertTriangle, Building2, CheckCircle2, XCircle } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { requirePortalActor } from "@/lib/auth";
import { FACILITY_ADMIN_ROLES } from "@/lib/rbac";

export default async function FacilityPortalPage() {
  const actor = await requirePortalActor(FACILITY_ADMIN_ROLES);
  const facility = actor.facility;

  const facilityTypeLabel =
    facility?.type === "BLOOD_BANK" ? "Blood Bank" : "Hospital";

  return (
    <PortalShell
      actorName={actor.name}
      actorEmail={actor.email}
      role={actor.role}
      facilityBadge={facility ? `${facility.name} (${facilityTypeLabel})` : null}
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

          {facility?.verificationStatus === "VERIFIED" ? (
            <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-medium text-teal-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Verified Facility
            </span>
          ) : facility?.verificationStatus === "REJECTED" ? (
            <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-xs font-medium text-rose-800">
              <XCircle className="h-3.5 w-3.5" />
              Verification Rejected
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-medium text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5" />
              Pending Verification
            </span>
          )}
        </div>

        {facility?.verificationStatus !== "VERIFIED" ? (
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
        ) : null}

        <div className="grid gap-5 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Facility Type
            </p>
            <p className="mt-2 text-lg font-semibold text-slate-900">
              {facilityTypeLabel}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {facility ? `${facility.city} · ${facility.address}` : "No facility"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Designated Administrator
            </p>
            <p className="mt-2 text-lg font-semibold text-slate-900">
              {actor.name}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              One designated admin per facility (BR-04)
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Verification Status
            </p>
            <p className="mt-2 text-lg font-semibold text-slate-900">
              {facility?.verificationStatus ?? "UNKNOWN"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Enforced on every facility API handler
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
              <Building2 className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Slice 1 Verified — Facility Portal Shell
              </h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Unit inventory tracking, FEFO atomic reservation, and incoming
                request queues will be added in the upcoming vertical slices.
              </p>
            </div>
          </div>
        </div>
      </div>
    </PortalShell>
  );
}
