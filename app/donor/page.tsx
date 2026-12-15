import { CheckCircle2, HeartHandshake, ShieldCheck } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { requirePortalActor } from "@/lib/auth";
import { db } from "@/lib/db";
import { BLOOD_GROUP_LABELS } from "@/lib/utils";

export default async function DonorPortalPage() {
  const actor = await requirePortalActor(["INDIVIDUAL"]);

  const donorProfile = await db.donorProfile.findUnique({
    where: { userId: actor.id },
    include: {
      consents: {
        where: { withdrawnAt: null },
        take: 1,
      },
    },
  });

  const hasActiveConsent = (donorProfile?.consents.length ?? 0) > 0;

  return (
    <PortalShell
      actorName={actor.name}
      actorEmail={actor.email}
      role={actor.role}
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Individual &amp; Donor Portal
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Welcome back, {actor.name}. Your account is active and email-verified.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-medium text-teal-800">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Verified Individual Account
          </span>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Blood Group
            </p>
            <p className="mt-2 text-2xl font-bold text-rose-700">
              {donorProfile ? BLOOD_GROUP_LABELS[donorProfile.bloodGroup] : "Not set"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {donorProfile?.city ?? "Profile location pending"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Donor Contact Consent
            </p>
            <p className="mt-2 text-lg font-semibold text-slate-900">
              {hasActiveConsent ? "Active Consent" : "Not Granted"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Controlled by consent records (BR-25)
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Access Scope
            </p>
            <div className="mt-2 flex items-center gap-2 text-sm font-medium text-slate-900">
              <ShieldCheck className="h-4 w-4 text-teal-700" />
              <span>Individual Portal Only</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Unit-level facility inventory is restricted (BR-28)
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-700 border border-rose-100">
              <HeartHandshake className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Slice 1 Verified — Auth &amp; RBAC Foundation
              </h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Donor profile editing, preliminary eligibility checks, and
                emergency request submission will unlock in the upcoming
                vertical slices.
              </p>
            </div>
          </div>
        </div>
      </div>
    </PortalShell>
  );
}
