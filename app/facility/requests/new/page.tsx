import { AlertTriangle } from "lucide-react";
import { NewRequestForm } from "@/components/new-request-form";
import { PortalShell } from "@/components/portal-shell";
import { requirePortalActor } from "@/lib/auth";
import { FACILITY_ADMIN_ROLES } from "@/lib/rbac";
import { listVerifiedTargetFacilities } from "@/lib/services/request.service";

export default async function FacilityNewRequestPage() {
  const actor = await requirePortalActor(FACILITY_ADMIN_ROLES);
  const facility = actor.facility;

  const facilityTypeLabel =
    facility?.type === "BLOOD_BANK" ? "Blood Bank" : "Hospital";
  const isVerified = facility?.verificationStatus === "VERIFIED";

  const facilities = isVerified ? await listVerifiedTargetFacilities(actor) : [];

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
        <div className="border-b border-slate-200 pb-5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Request Blood from Another Facility
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Raise an inter-facility replenishment request to another verified
            hospital or blood bank. Your own facility is excluded (BR-24).
          </p>
        </div>

        {!isVerified ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold">
                  Inter-Facility Requests Locked (BR-03)
                </h2>
                <p className="text-xs text-amber-900 leading-relaxed">
                  Your facility must be verified by a Platform Administrator
                  before requesting blood from partner facilities.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <NewRequestForm
            facilities={facilities}
            redirectPrefix="/facility/requests"
            isInterFacility
          />
        )}
      </div>
    </PortalShell>
  );
}
