"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  Clock,
  Droplets,
  Loader2,
  XCircle,
} from "lucide-react";
import type { FacilityType, VerificationStatus } from "@prisma/client";
import { cn } from "@/lib/utils";

export interface AdminFacilityItem {
  id: string;
  name: string;
  type: FacilityType;
  licenceNo: string;
  city: string;
  address: string;
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
  createdAt: string;
  admin: {
    id: string;
    name: string;
    email: string;
  };
}

type FilterTab = "PENDING" | "VERIFIED" | "REJECTED" | "ALL";

export function VerificationQueueClient({
  initialFacilities,
}: {
  initialFacilities: AdminFacilityItem[];
}) {
  const router = useRouter();
  const [facilities, setFacilities] = useState(initialFacilities);
  const [tab, setTab] = useState<FilterTab>("PENDING");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const filtered = facilities.filter((f) =>
    tab === "ALL" ? true : f.verificationStatus === tab
  );

  const pendingCount = facilities.filter(
    (f) => f.verificationStatus === "PENDING"
  ).length;

  async function handleDecision(
    facilityId: string,
    payload: { action: "APPROVE" } | { action: "REJECT"; reason: string }
  ) {
    setError(null);
    setBusyId(facilityId);
    try {
      const res = await fetch(`/api/admin/facilities/${facilityId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to update verification status.");
        setBusyId(null);
        return;
      }

      setFacilities((prev) =>
        prev.map((item) =>
          item.id === facilityId
            ? {
                ...item,
                verificationStatus: data.facility.verificationStatus,
                rejectionReason: data.facility.rejectionReason,
              }
            : item
        )
      );
      setRejectingId(null);
      setReason("");
      router.refresh();
    } catch {
      setError("Network error while updating facility status.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {(
          [
            { key: "PENDING", label: `Pending (${pendingCount})` },
            { key: "VERIFIED", label: "Verified" },
            { key: "REJECTED", label: "Rejected" },
            { key: "ALL", label: "All Facilities" },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors",
              tab === item.key
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No facilities in this view.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((facility) => {
            const isPending = facility.verificationStatus === "PENDING";
            const isBusy = busyId === facility.id;
            const isRejecting = rejectingId === facility.id;

            return (
              <div
                key={facility.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-slate-300"
              >
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                        {facility.type === "BLOOD_BANK" ? (
                          <Droplets className="h-4 w-4 text-rose-700" />
                        ) : (
                          <Building2 className="h-4 w-4 text-slate-700" />
                        )}
                      </span>
                      <h3 className="text-base font-semibold text-slate-900">
                        {facility.name}
                      </h3>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {facility.type === "BLOOD_BANK"
                          ? "Blood Bank"
                          : "Hospital"}
                      </span>
                      {facility.verificationStatus === "VERIFIED" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-medium text-teal-800">
                          <CheckCircle2 className="h-3 w-3" />
                          Verified
                        </span>
                      ) : facility.verificationStatus === "REJECTED" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-medium text-rose-800">
                          <XCircle className="h-3 w-3" />
                          Rejected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                          <Clock className="h-3 w-3" />
                          Pending Review
                        </span>
                      )}
                    </div>

                    <div className="grid gap-1 sm:grid-cols-2 text-xs text-slate-600 pt-1">
                      <p>
                        <span className="text-slate-400">Licence:</span>{" "}
                        <span className="font-mono font-medium text-slate-800">
                          {facility.licenceNo}
                        </span>
                      </p>
                      <p>
                        <span className="text-slate-400">Location:</span>{" "}
                        {facility.city} · {facility.address}
                      </p>
                      <p>
                        <span className="text-slate-400">Designated Admin:</span>{" "}
                        {facility.admin.name} ({facility.admin.email})
                      </p>
                      <p>
                        <span className="text-slate-400">Submitted:</span>{" "}
                        {new Date(facility.createdAt).toLocaleDateString()}
                      </p>
                    </div>

                    {facility.rejectionReason ? (
                      <p className="rounded-lg bg-rose-50 border border-rose-100 px-3 py-2 text-xs text-rose-800">
                        <strong>Rejection Reason:</strong>{" "}
                        {facility.rejectionReason}
                      </p>
                    ) : null}
                  </div>

                  {isPending ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleDecision(facility.id, { action: "APPROVE" })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-teal-800 disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectingId(isRejecting ? null : facility.id);
                          setReason("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  ) : null}
                </div>

                {isRejecting ? (
                  <div className="mt-4 border-t border-slate-100 pt-4 space-y-3">
                    <label
                      htmlFor={`reason-${facility.id}`}
                      className="block text-xs font-medium text-slate-700"
                    >
                      Rejection Reason (required for audit log &amp; facility notice)
                    </label>
                    <textarea
                      id={`reason-${facility.id}`}
                      rows={2}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="e.g., Licence document number could not be verified with provincial registry."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-rose-600 focus:outline-none focus:ring-1 focus:ring-rose-600"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(null);
                          setReason("");
                        }}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || reason.trim().length < 3}
                        onClick={() =>
                          handleDecision(facility.id, {
                            action: "REJECT",
                            reason: reason.trim(),
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-rose-800 disabled:opacity-50"
                      >
                        Confirm Rejection
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
