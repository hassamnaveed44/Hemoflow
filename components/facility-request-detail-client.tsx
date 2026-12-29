"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  PackageCheck,
  XCircle,
} from "lucide-react";
import type { RequestStatus } from "@prisma/client";
import { cn } from "@/lib/utils";

interface UnitPreviewRow {
  id: string;
  unitCode: string;
  expiryDate: string;
  status: string;
}

export function FacilityRequestDetailClient({
  requestId,
  status,
  unitsRequired,
  isAssignedFacilityAdmin,
  canAccept,
  canCloserTakeOver,
  canDecline,
  assignedFacilityName,
  assignedDistanceKm,
  myDistanceKm,
  totalEligibleStock,
  fefoPreviewUnits,
  reservedUnits,
}: {
  requestId: string;
  status: RequestStatus;
  unitsRequired: number;
  isAssignedFacilityAdmin: boolean;
  canAccept: boolean;
  canCloserTakeOver: boolean;
  canDecline: boolean;
  assignedFacilityName: string | null;
  assignedDistanceKm: number | null;
  myDistanceKm: number | null;
  totalEligibleStock: number | null;
  fefoPreviewUnits: UnitPreviewRow[];
  reservedUnits: UnitPreviewRow[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!canAccept && !canDecline && !isAssignedFacilityAdmin) {
    return null;
  }

  const hasEnoughStock =
    totalEligibleStock !== null && totalEligibleStock >= unitsRequired;

  async function callAction(
    endpoint: "accept" | "reject" | "fulfil",
    body?: Record<string, unknown>
  ) {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/requests/${requestId}/${endpoint}`, {
        method: "PATCH",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to update request.");
        setBusy(false);
        return;
      }
      setRejectOpen(false);
      router.refresh();
    } catch {
      setError("Network error while updating request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      ) : null}

      {canCloserTakeOver ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <strong>Closer-Facility Priority:</strong> Currently accepted by{" "}
          <strong>{assignedFacilityName ?? "another facility"}</strong> (
          {assignedDistanceKm} km away). Because your facility is closer (
          <strong>{myDistanceKm} km</strong>), accepting will reserve your units
          and automatically release their reservation back to stock.
        </div>
      ) : null}

      {canAccept || canDecline ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                FEFO Stock Check &amp; Reservation Preview
              </h2>
              <p className="text-xs text-slate-500">
                Eligible stored, non-expired units available:{" "}
                <strong
                  className={cn(
                    hasEnoughStock ? "text-teal-700" : "text-rose-700"
                  )}
                >
                  {totalEligibleStock ?? 0}
                </strong>{" "}
                / {unitsRequired} required
              </p>
            </div>

            {!hasEnoughStock ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-xs font-medium text-rose-800">
                <AlertTriangle className="h-3.5 w-3.5" />
                Insufficient Stock (BR-20)
              </span>
            ) : null}
          </div>

          {fefoPreviewUnits.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700">
                Earliest-expiring units selected for atomic reservation (BR-12):
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {fefoPreviewUnits.map((u) => (
                  <div
                    key={u.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <span className="font-mono font-medium text-slate-900">
                      {u.unitCode}
                    </span>
                    <span className="text-slate-500">
                      Exp: {u.expiryDate.slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            {canAccept ? (
              <button
                type="button"
                disabled={busy || !hasEnoughStock}
                onClick={() => void callAction("accept")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-teal-800 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                {canCloserTakeOver
                  ? "Claim as Closer Facility & Reserve Units"
                  : "Accept & Reserve Units"}
              </button>
            ) : null}

            {canDecline ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void callAction("reject", { reason: "unavailable" })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-50"
                >
                  Mark Unavailable
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setRejectOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Decline with Reason
                </button>
              </>
            ) : null}
          </div>

          {rejectOpen && canDecline ? (
            <div className="border-t border-slate-100 pt-4 space-y-3">
              <label
                htmlFor="reject-reason"
                className="block text-xs font-medium text-slate-700"
              >
                Decline Reason (required · other nearby facilities stay open)
              </label>
              <textarea
                id="reject-reason"
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain why your facility cannot fulfil this request..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectOpen(false)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || reason.trim().length < 2}
                  onClick={() =>
                    void callAction("reject", { reason: reason.trim() })
                  }
                  className="rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-rose-800 disabled:opacity-50"
                >
                  Confirm Decline
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {isAssignedFacilityAdmin &&
      (status === "ACCEPTED" || status === "FULFILLED") &&
      reservedUnits.length > 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {status === "FULFILLED"
                  ? "Issued Units (Fulfilled)"
                  : "Reserved Units Ready for Issue"}
              </h2>
              <p className="text-xs text-slate-500">
                Fulfilment atomically issues these exact {unitsRequired} unit(s)
                (BR-14, BR-23).
              </p>
            </div>

            {status === "ACCEPTED" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void callAction("fulfil")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-rose-800 disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <PackageCheck className="h-3.5 w-3.5" />
                )}
                Fulfil &amp; Issue Reserved Units
              </button>
            ) : null}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {reservedUnits.map((u) => (
              <div
                key={u.id}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-mono font-semibold text-slate-900">
                    {u.unitCode}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Expiry: {u.expiryDate.slice(0, 10)}
                  </p>
                </div>
                <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                  {u.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
