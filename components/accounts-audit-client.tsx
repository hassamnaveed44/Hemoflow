"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search, ShieldAlert, ShieldCheck } from "lucide-react";
import type { AccountStatus, Role, VerificationStatus } from "@prisma/client";
import { cn, ROLE_LABELS } from "@/lib/utils";

export interface AdminAccountRow {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: AccountStatus;
  emailVerified: boolean;
  createdAt: string;
  facility: {
    id: string;
    name: string;
    verificationStatus: VerificationStatus;
  } | null;
}

export interface AdminAuditRow {
  id: string;
  action: string;
  entity: string;
  entityId: string;
  details: unknown;
  timestamp: string;
  user: {
    name: string;
    email: string;
  } | null;
}

export function AccountsAuditClient({
  currentActorId,
  initialAccounts,
  initialAudits,
}: {
  currentActorId: string;
  initialAccounts: AdminAccountRow[];
  initialAudits: AdminAuditRow[];
}) {
  const router = useRouter();
  const [view, setView] = useState<"ACCOUNTS" | "AUDIT">("ACCOUNTS");
  const [accounts, setAccounts] = useState(initialAccounts);
  const [audits, setAudits] = useState(initialAudits);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [entityFilter, setEntityFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [loadingAudits, setLoadingAudits] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggleStatus(account: AdminAccountRow) {
    setError(null);
    setBusyUserId(account.id);
    const action = account.status === "ACTIVE" ? "SUSPEND" : "REACTIVATE";

    try {
      const res = await fetch("/api/admin/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: account.id, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to update account status.");
        setBusyUserId(null);
        return;
      }

      setAccounts((prev) =>
        prev.map((a) =>
          a.id === account.id ? { ...a, status: data.account.status } : a
        )
      );
      await refreshAudits();
      router.refresh();
    } catch {
      setError("Network error while updating account status.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function refreshAudits(
    nextEntity = entityFilter,
    nextAction = actionFilter
  ) {
    setLoadingAudits(true);
    try {
      const params = new URLSearchParams();
      if (nextEntity) params.set("entity", nextEntity);
      if (nextAction.trim()) params.set("action", nextAction.trim());

      const res = await fetch(`/api/admin/audit?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setAudits(data.logs);
      }
    } finally {
      setLoadingAudits(false);
    }
  }

  return (
    <div className="space-y-5">
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      ) : null}

      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setView("ACCOUNTS")}
          className={cn(
            "rounded-lg px-4 py-1.5 text-xs font-medium transition-colors",
            view === "ACCOUNTS"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          Accounts ({accounts.length})
        </button>
        <button
          type="button"
          onClick={() => setView("AUDIT")}
          className={cn(
            "rounded-lg px-4 py-1.5 text-xs font-medium transition-colors",
            view === "AUDIT"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          )}
        >
          Audit Trail ({audits.length})
        </button>
      </div>

      {view === "ACCOUNTS" ? (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-medium">User</th>
                  <th className="px-5 py-3 font-medium">Role</th>
                  <th className="px-5 py-3 font-medium">Facility</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accounts.map((acct) => {
                  const isSelf = acct.id === currentActorId;
                  const isBusy = busyUserId === acct.id;
                  return (
                    <tr key={acct.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{acct.name}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {acct.email}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">
                        {ROLE_LABELS[acct.role]}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">
                        {acct.facility ? (
                          <span>
                            {acct.facility.name}{" "}
                            <span className="text-[11px] text-slate-400">
                              ({acct.facility.verificationStatus})
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        {acct.status === "ACTIVE" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-medium text-teal-800">
                            <ShieldCheck className="h-3 w-3" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-medium text-rose-800">
                            <ShieldAlert className="h-3 w-3" />
                            Suspended
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={isSelf || isBusy}
                          onClick={() => toggleStatus(acct)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed",
                            acct.status === "ACTIVE"
                              ? "border border-rose-300 bg-white text-rose-700 hover:bg-rose-50"
                              : "bg-teal-700 text-white hover:bg-teal-800"
                          )}
                        >
                          {isBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : null}
                          {acct.status === "ACTIVE" ? "Suspend" : "Reactivate"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <select
              value={entityFilter}
              onChange={(e) => {
                setEntityFilter(e.target.value);
                void refreshAudits(e.target.value, actionFilter);
              }}
              aria-label="Filter by entity"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
            >
              <option value="">All Entities</option>
              <option value="Facility">Facility</option>
              <option value="User">User</option>
              <option value="DonorProfile">DonorProfile</option>
              <option value="System">System</option>
            </select>

            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    void refreshAudits(entityFilter, actionFilter);
                  }
                }}
                placeholder="Filter action (e.g., FACILITY_APPROVED)..."
                className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs text-slate-900"
              />
            </div>

            <button
              type="button"
              onClick={() => void refreshAudits(entityFilter, actionFilter)}
              disabled={loadingAudits}
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {loadingAudits ? "Filtering..." : "Apply Filter"}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3 font-medium">Action</th>
                    <th className="px-5 py-3 font-medium">Entity</th>
                    <th className="px-5 py-3 font-medium">Actor</th>
                    <th className="px-5 py-3 font-medium">Details</th>
                    <th className="px-5 py-3 font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {audits.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono font-medium text-slate-900">
                        {log.action}
                      </td>
                      <td className="px-5 py-3 text-slate-600">
                        {log.entity} ·{" "}
                        <span className="font-mono text-[11px]">
                          {log.entityId}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-slate-600">
                        {log.user?.email ?? "System"}
                      </td>
                      <td className="px-5 py-3 font-mono text-[11px] text-slate-500 max-w-xs truncate">
                        {log.details ? JSON.stringify(log.details) : "—"}
                      </td>
                      <td className="px-5 py-3 text-slate-500 whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
