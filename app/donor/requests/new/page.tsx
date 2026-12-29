import { NewRequestForm } from "@/components/new-request-form";
import { PortalShell } from "@/components/portal-shell";
import { requirePortalActor } from "@/lib/auth";
import { DEFAULT_SEARCH_RADIUS_KM } from "@/lib/config/locations";
import {
  listVerifiedTargetFacilities,
  resolveActorCoordinates,
} from "@/lib/services/request.service";

export default async function DonorNewRequestPage() {
  const actor = await requirePortalActor(["INDIVIDUAL"]);
  const [facilities, coords] = await Promise.all([
    listVerifiedTargetFacilities(actor, DEFAULT_SEARCH_RADIUS_KM),
    resolveActorCoordinates(actor),
  ]);

  return (
    <PortalShell
      actorName={actor.name}
      actorEmail={actor.email}
      role={actor.role}
    >
      <div className="space-y-6">
        <div className="border-b border-slate-200 pb-5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Broadcast Emergency Blood Request
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Your request is broadcast automatically to all verified hospitals and
            blood banks within your chosen radius, prioritizing the closest
            accepting facility.
          </p>
        </div>

        <NewRequestForm
          initialFacilities={facilities}
          initialLocation={{
            city: coords?.city ?? actor.city ?? "",
            address: actor.address ?? "",
            latitude: coords ? String(coords.latitude) : "",
            longitude: coords ? String(coords.longitude) : "",
          }}
          redirectPrefix="/donor/requests"
        />
      </div>
    </PortalShell>
  );
}
