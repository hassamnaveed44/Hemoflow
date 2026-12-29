import Link from "next/link";
import { ArrowRight, CheckCircle2, Plus, ShieldCheck } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { RequestStatusBadge, UrgencyBadge } from "@/components/request-badges";
import { requirePortalActor } from "@/lib/auth";
import { db } from "@/lib/db";
import { BLOOD_GROUP_LABELS, COMPONENT_LABELS } from "@/lib/utils";
import { evaluateDonorEligibility } from "@/lib/validators/donor";

export default async function DonorPortalPage() {
  const actor = await requirePortalActor(["INDIVIDUAL"]);

  const [donorProfile, requests] = await Promise.all([
    db.donorProfile.findUnique({
      where: { userId: actor.id },
      include: {
        consents: {
          where: { withdrawnAt: null },
          take: 1,
        },
      },
    }),
    db.bloodRequest.findMany({
      where: { requesterId: actor.id },
      orderBy: { createdAt: "desc" },
      include: {
        facility: { select: { name: true, city: true } },
        _count: { select: { targets: true } },
      },
    }),
  ]);

  const hasActiveConsent = (donorProfile?.consents.length ?? 0) > 0;
  const eligibility = evaluateDonorEligibility(donorProfile);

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
              Welcome back, {actor.name}. Track your emergency blood requests or
              submit a new request to a verified facility.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-medium text-teal-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Verified Account
            </span>
            <Link
              href="/donor/requests/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-rose-800"
            >
              <Plus className="h-3.5 w-3.5" />
              New Blood Request
            </Link>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Blood Group &amp; Eligibility
            </p>
            <p className="mt-2 text-2xl font-bold text-rose-700">
              {donorProfile
                ? BLOOD_GROUP_LABELS[donorProfile.bloodGroup]
                : "Not set"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {eligibility.isEligible
                ? "Preliminary eligible"
                : eligibility.status === "NOT_ELIGIBLE"
                  ? "Preliminary not eligible"
                  : "Complete profile for check"}{" "}
              ·{" "}
              <Link
                href="/donor/profile"
                className="font-medium text-rose-700 hover:underline"
              >
                Edit profile →
              </Link>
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
              Active Requests
            </p>
            <div className="mt-2 flex items-center gap-2 text-2xl font-bold text-slate-900">
              <span>{requests.length}</span>
              <ShieldCheck className="h-4 w-4 text-teal-700" />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Unit-level facility stock stays private (BR-28)
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              My Blood Requests
            </h2>
            <Link
              href="/donor/requests/new"
              className="text-xs font-medium text-rose-700 hover:underline"
            >
              Raise emergency request →
            </Link>
          </div>

          {requests.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              You have not raised any blood requests yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3 font-medium">Request</th>
                    <th className="px-5 py-3 font-medium">Target Facility</th>
                    <th className="px-5 py-3 font-medium">Blood &amp; Units</th>
                    <th className="px-5 py-3 font-medium">Urgency</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium text-right">Track</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {requests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono font-semibold text-slate-900">
                        {req.requestCode}
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">
                        {req.facility ? (
                          <>
                            {req.facility.name}{" "}
                            <span className="text-slate-400">
                              (
                              {req.assignedDistanceKm !== null
                                ? `${req.assignedDistanceKm} km`
                                : req.facility.city}
                              )
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-600">
                            Broadcast ({req._count.targets} nearby ·{" "}
                            {req.searchRadiusKm} km)
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="font-semibold text-rose-700">
                          {BLOOD_GROUP_LABELS[req.bloodGroup]}
                        </span>{" "}
                        · {COMPONENT_LABELS[req.component]} ({req.unitsRequired})
                      </td>
                      <td className="px-5 py-3.5">
                        <UrgencyBadge urgency={req.urgency} />
                      </td>
                      <td className="px-5 py-3.5">
                        <RequestStatusBadge status={req.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href={`/donor/requests/${req.id}`}
                          className="inline-flex items-center gap-1 font-medium text-rose-700 hover:underline"
                        >
                          View
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </PortalShell>
  );
}
