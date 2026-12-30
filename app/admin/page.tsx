import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { requirePortalActor } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function AdminPortalPage() {
  const actor = await requirePortalActor(["PLATFORM_ADMIN"]);

  const [userCount, verifiedFacilities, pendingFacilities, recentAudits] =
    await Promise.all([
      db.user.count(),
      db.facility.count({ where: { verificationStatus: "VERIFIED" } }),
      db.facility.count({ where: { verificationStatus: "PENDING" } }),
      db.auditLog.findMany({
        orderBy: { timestamp: "desc" },
        take: 8,
        include: {
          user: { select: { name: true, email: true } },
        },
      }),
    ]);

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
              Platform Administration
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              System governance, facility verification oversight, and append-only audit visibility.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-medium text-teal-800">
            <ShieldCheck className="h-3.5 w-3.5" />
            Platform Admin Access
          </span>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Registered Accounts
            </p>
            <p className="mt-2 text-3xl font-bold text-slate-900">{userCount}</p>
            <p className="mt-1 text-xs text-slate-500">
              Across 4 server-enforced roles
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Verified Facilities
            </p>
            <p className="mt-2 text-3xl font-bold text-teal-700">
              {verifiedFacilities}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Active hospitals and blood banks
            </p>
          </div>

          <Link
            href="/admin/verification"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-amber-300"
          >
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Pending Verification
            </p>
            <p className="mt-2 text-3xl font-bold text-amber-700">
              {pendingFacilities}
            </p>
            <p className="mt-1 text-xs font-medium text-amber-800">
              Open verification queue →
            </p>
          </Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Recent Audit Trail Entries
            </h2>
            <span className="text-xs text-slate-500">Append-only log</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-medium">Action</th>
                  <th className="px-5 py-3 font-medium">Entity</th>
                  <th className="px-5 py-3 font-medium">Actor</th>
                  <th className="px-5 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentAudits.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono font-medium text-slate-800">
                      {entry.action}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {entry.entity} · <span className="font-mono">{entry.entityId}</span>
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {entry.user?.email ?? "System"}
                    </td>
                    <td className="px-5 py-3 text-slate-500">
                      {entry.timestamp.toISOString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </PortalShell>
  );
}
