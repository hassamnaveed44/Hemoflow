import type { RequestStatus, Urgency } from "@prisma/client";
import { CheckCircle2, Clock, PackageCheck, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  switch (status) {
    case "PENDING":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
          <Clock className="h-3 w-3" />
          Pending
        </span>
      );
    case "ACCEPTED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-medium text-teal-800">
          <CheckCircle2 className="h-3 w-3" />
          Accepted (Reserved)
        </span>
      );
    case "FULFILLED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
          <PackageCheck className="h-3 w-3" />
          Fulfilled
        </span>
      );
    case "REJECTED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-medium text-rose-800">
          <XCircle className="h-3 w-3" />
          Rejected
        </span>
      );
  }
}

export function UrgencyBadge({ urgency }: { urgency: Urgency }) {
  switch (urgency) {
    case "CRITICAL":
      return (
        <span className="inline-flex items-center rounded-md bg-rose-700 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
          Critical
        </span>
      );
    case "URGENT":
      return (
        <span className="inline-flex items-center rounded-md bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-900">
          Urgent
        </span>
      );
    case "STANDARD":
      return (
        <span className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700">
          Standard
        </span>
      );
  }
}

export function RequestProgressStepper({ status }: { status: RequestStatus }) {
  if (status === "REJECTED") {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 flex items-center gap-3 text-xs text-rose-900">
        <XCircle className="h-5 w-5 text-rose-700 shrink-0" />
        <div>
          <p className="font-semibold">Request Closed — Rejected</p>
          <p className="text-rose-800">
            This request was declined by the target facility. See the reason below.
          </p>
        </div>
      </div>
    );
  }

  const steps = [
    { key: "PENDING", label: "Submitted", sub: "Awaiting facility review" },
    { key: "ACCEPTED", label: "Accepted", sub: "Units reserved (FEFO)" },
    { key: "FULFILLED", label: "Fulfilled", sub: "Reserved units issued" },
  ] as const;

  const activeIdx =
    status === "FULFILLED" ? 2 : status === "ACCEPTED" ? 1 : 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="grid gap-4 sm:grid-cols-3">
        {steps.map((step, idx) => {
          const completed = idx <= activeIdx;
          return (
            <div key={step.key} className="flex items-start gap-3">
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold border",
                  completed
                    ? "bg-teal-700 border-teal-700 text-white"
                    : "bg-slate-50 border-slate-300 text-slate-400"
                )}
              >
                {idx + 1}
              </span>
              <div>
                <p
                  className={cn(
                    "text-xs font-semibold",
                    completed ? "text-slate-900" : "text-slate-400"
                  )}
                >
                  {step.label}
                </p>
                <p className="text-[11px] text-slate-500">{step.sub}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
