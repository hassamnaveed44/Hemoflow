import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Droplets,
  HeartHandshake,
  ShieldCheck,
} from "lucide-react";
import { HemoflowLogo } from "@/components/hemoflow-logo";
import { resolveSession } from "@/lib/auth";
import { getPortalPathForRole } from "@/lib/utils";

const SAMPLE_STOCK_PREVIEW = [
  { group: "O+", component: "Packed Red Cells", units: 18, status: "Healthy" },
  { group: "O−", component: "Packed Red Cells", units: 4, status: "Low Stock" },
  { group: "A+", component: "Whole Blood", units: 11, status: "Healthy" },
  { group: "B+", component: "Fresh Frozen Plasma", units: 9, status: "Healthy" },
];

const PORTAL_CARDS = [
  {
    title: "Individual & Donor",
    description:
      "Manage your donor profile, grant or withdraw contact consent, and raise emergency blood requests to verified facilities.",
    icon: HeartHandshake,
  },
  {
    title: "Hospital Administrator",
    description:
      "Track blood units by group, component, and expiry, accept requests with atomic FEFO reservation, and fulfil safely.",
    icon: Building2,
  },
  {
    title: "Blood Bank Administrator",
    description:
      "Coordinate verified blood bank stock, respond to hospital and family requests, and maintain unit-level traceability.",
    icon: Droplets,
  },
  {
    title: "Platform Administrator",
    description:
      "Verify facility licences before activation, oversee account status, and review the append-only system audit trail.",
    icon: ShieldCheck,
  },
];

export default async function LandingPage() {
  const session = await resolveSession();
  const portalHref =
    session.state === "ACTIVE"
      ? getPortalPathForRole(session.actor.role)
      : "/sign-in";

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <HemoflowLogo />
          <div className="flex items-center gap-3">
            {session.state === "ACTIVE" ? (
              <Link
                href={portalHref}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-rose-800"
              >
                Open My Portal
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/sign-in"
                  className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-rose-800"
                >
                  Register
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-6 py-16 md:py-20 grid gap-12 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7 space-y-6 animate-fade-slide">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Verified Facility Network · Unit-Level Traceability</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-slate-900 leading-[1.12]">
              Real-time blood supply coordination, built for clinical accountability.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 max-w-2xl leading-relaxed">
              Hemoflow replaces fragmented paper registers and urgent phone chains
              with verified hospital and blood bank accounts, expiry-aware unit
              tracking, and atomic emergency request fulfilment.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href={portalHref}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-700 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-rose-800"
              >
                {session.state === "ACTIVE" ? "Continue to Portal" : "Sign In to Portal"}
                <ArrowRight className="h-4 w-4" />
              </Link>
              {session.state !== "ACTIVE" ? (
                <Link
                  href="/register"
                  className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Register Facility or Donor
                </Link>
              ) : null}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Facility Stock Snapshot
                  </h2>
                  <p className="text-xs text-slate-500">
                    Gujrat City Hospital · Demo Preview
                  </p>
                </div>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  Sample Data
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {SAMPLE_STOCK_PREVIEW.map((item) => (
                  <div
                    key={item.group}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition-colors hover:border-slate-300"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-bold text-slate-900">
                        {item.group}
                      </span>
                      <span
                        className={
                          item.status === "Low Stock"
                            ? "rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-800"
                            : "rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-semibold text-teal-800"
                        }
                      >
                        {item.status}
                      </span>
                    </div>
                    <p className="mt-1 text-2xl font-semibold text-slate-900">
                      {item.units}{" "}
                      <span className="text-xs font-normal text-slate-500">
                        units
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {item.component}
                    </p>
                  </div>
                ))}
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed pt-1">
                Preview uses fictional sample figures. Live unit counts and FEFO
                reservations are visible inside authenticated facility portals.
              </p>
            </div>
          </div>
        </section>

        <section
          id="roles"
          className="border-t border-slate-200 bg-white py-14"
        >
          <div className="max-w-6xl mx-auto px-6">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                Four role-scoped portals, one source of truth
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Every action is validated and authorized server-side with an
                append-only audit trail.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {PORTAL_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 transition-colors hover:bg-white hover:border-slate-300"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-50 text-rose-700 border border-rose-100">
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <h3 className="mt-4 text-sm font-semibold text-slate-900">
                      {card.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Hemoflow · BSCS Final Year Project (Group 39, UOG)</span>
          <span>Release 1 Operational Core · Fictional Demo Environment</span>
        </div>
      </footer>
    </div>
  );
}
