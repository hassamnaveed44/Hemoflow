import { PortalShell } from "@/components/portal-shell";
import { VerificationQueueClient } from "@/components/verification-queue-client";
import { requirePortalActor } from "@/lib/auth";
import { listFacilitiesForAdmin } from "@/lib/services/admin.service";

export default async function AdminVerificationPage() {
  const actor = await requirePortalActor(["PLATFORM_ADMIN"]);
  const facilities = await listFacilitiesForAdmin();

  const serialized = facilities.map((f) => ({
    id: f.id,
    name: f.name,
    type: f.type,
    licenceNo: f.licenceNo,
    city: f.city,
    address: f.address,
    verificationStatus: f.verificationStatus,
    rejectionReason: f.rejectionReason,
    createdAt: f.createdAt.toISOString(),
    admin: f.admin,
  }));

  return (
    <PortalShell
      actorName={actor.name}
      actorEmail={actor.email}
      role={actor.role}
    >
      <div className="space-y-6">
        <div className="border-b border-slate-200 pb-5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Facility Verification Queue
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Verify hospital and blood bank licence numbers before enabling
            inventory or request workflows (BR-03).
          </p>
        </div>

        <VerificationQueueClient initialFacilities={serialized} />
      </div>
    </PortalShell>
  );
}
