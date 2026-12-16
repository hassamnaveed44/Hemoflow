import { AlertTriangle } from "lucide-react";
import { FacilityInventoryClient } from "@/components/facility-inventory-client";
import { PortalShell } from "@/components/portal-shell";
import { requirePortalActor } from "@/lib/auth";
import { FACILITY_ADMIN_ROLES } from "@/lib/rbac";
import { listFacilityUnits } from "@/lib/services/inventory.service";

export default async function FacilityInventoryPage() {
  const actor = await requirePortalActor(FACILITY_ADMIN_ROLES);
  const facility = actor.facility;

  const facilityTypeLabel =
    facility?.type === "BLOOD_BANK" ? "Blood Bank" : "Hospital";
  const isVerified = facility?.verificationStatus === "VERIFIED";

  const units = isVerified ? await listFacilityUnits(actor) : [];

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
            Unit Inventory
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Unit-level tracking sorted earliest expiry first (FEFO), with
            configurable shelf-life defaults and append-only audit logging.
          </p>
        </div>

        {!isVerified ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold">
                  Inventory Locked Until Facility Verification (BR-03)
                </h2>
                <p className="text-xs text-amber-900 leading-relaxed">
                  Unverified facilities cannot view or add blood units until a
                  Platform Administrator approves your licence.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <FacilityInventoryClient
            initialUnits={units.map((u) => ({
              id: u.id,
              unitCode: u.unitCode,
              bloodGroup: u.bloodGroup,
              component: u.component,
              collectionDate: u.collectionDate.toISOString(),
              expiryDate: u.expiryDate.toISOString(),
              status: u.status,
              request: u.request,
              expirySeverity: u.expirySeverity,
            }))}
          />
        )}
      </div>
    </PortalShell>
  );
}
