import { NewRequestForm } from "@/components/new-request-form";
import { PortalShell } from "@/components/portal-shell";
import { requirePortalActor } from "@/lib/auth";
import { listVerifiedTargetFacilities } from "@/lib/services/request.service";

export default async function DonorNewRequestPage() {
  const actor = await requirePortalActor(["INDIVIDUAL"]);
  const facilities = await listVerifiedTargetFacilities(actor);

  return (
    <PortalShell
      actorName={actor.name}
      actorEmail={actor.email}
      role={actor.role}
    >
      <div className="space-y-6">
        <div className="border-b border-slate-200 pb-5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Raise Emergency Blood Request
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Select a verified hospital or blood bank and specify the required
            blood group, component, units, and urgency (BR-03, BR-17).
          </p>
        </div>

        <NewRequestForm
          facilities={facilities}
          redirectPrefix="/donor/requests"
        />
      </div>
    </PortalShell>
  );
}
