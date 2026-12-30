import { DonorProfileClient } from "@/components/donor-profile-client";
import { PortalShell } from "@/components/portal-shell";
import { requirePortalActor } from "@/lib/auth";
import { getDonorProfileForActor } from "@/lib/services/donor.service";

export default async function DonorProfilePage() {
  const actor = await requirePortalActor(["INDIVIDUAL"]);
  const data = await getDonorProfileForActor(actor);

  return (
    <PortalShell
      actorName={actor.name}
      actorEmail={actor.email}
      role={actor.role}
    >
      <div className="space-y-6">
        <div className="border-b border-slate-200 pb-5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Profile &amp; Donor Registration
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your personal donor record, view preliminary eligibility
            rules, and grant or withdraw contact consent (BR-25, BR-26).
          </p>
        </div>

        <DonorProfileClient
          initialName={data.user.name}
          email={data.user.email}
          initialProfile={
            data.profile
              ? {
                  id: data.profile.id,
                  bloodGroup: data.profile.bloodGroup,
                  weightKg: data.profile.weightKg,
                  dateOfBirth: data.profile.dateOfBirth
                    ? data.profile.dateOfBirth.toISOString()
                    : null,
                  lastDonationDate: data.profile.lastDonationDate
                    ? data.profile.lastDonationDate.toISOString()
                    : null,
                  city: data.profile.city,
                  address: data.profile.address,
                  latitude: data.profile.latitude,
                  longitude: data.profile.longitude,
                }
              : null
          }
          initialActiveConsent={
            data.activeConsent
              ? {
                  id: data.activeConsent.id,
                  grantedAt: data.activeConsent.grantedAt.toISOString(),
                  withdrawnAt: null,
                }
              : null
          }
          initialConsentHistory={data.consentHistory.map((c) => ({
            id: c.id,
            grantedAt: c.grantedAt.toISOString(),
            withdrawnAt: c.withdrawnAt ? c.withdrawnAt.toISOString() : null,
          }))}
        />
      </div>
    </PortalShell>
  );
}
