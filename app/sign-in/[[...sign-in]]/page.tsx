import Link from "next/link";
import { Suspense } from "react";
import { SignIn, SignOutButton } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { HemoflowLogo } from "@/components/hemoflow-logo";
import { resolveSession } from "@/lib/auth";
import { getPortalPathForRole } from "@/lib/utils";

const DEMO_ACCOUNTS = [
  { role: "Individual / Donor", email: "seomaster936@gmail.com" },
  { role: "Hospital Admin (Verified)", email: "threadhassam66@gmail.com" },
  { role: "Blood Bank Admin (Verified)", email: "hassamkhawaja44@gmail.com" },
  { role: "Platform Admin", email: "hassamnaveed44@gmail.com" },
  { role: "Hospital Admin (Pending)", email: "hassamnaveed44+pending@gmail.com" },
  { role: "Suspended Test User", email: "hassamnaveed44+suspended@gmail.com" },
];

async function SignInContent({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const [{ status }, session] = await Promise.all([
    searchParams,
    resolveSession(),
  ]);

  if (session.state === "ACTIVE") {
    redirect(getPortalPathForRole(session.actor.role));
  }

  const blockedState =
    session.state === "SUSPENDED"
      ? "suspended"
      : session.state === "EMAIL_UNVERIFIED"
        ? "unverified"
        : session.state === "UNREGISTERED"
          ? "unregistered"
          : status;

  return (
    <div className="lg:col-span-7 flex flex-col items-center">
      {blockedState === "suspended" ? (
        <div className="w-full max-w-md mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-rose-700 shrink-0 mt-0.5" />
            <div className="space-y-2">
              <p className="font-semibold">Account Suspended</p>
              <p className="text-xs text-rose-800 leading-relaxed">
                Your account has been suspended by a platform administrator and
                cannot access Hemoflow portals (BR-06).
              </p>
              <SignOutButton redirectUrl="/sign-in">
                <button
                  type="button"
                  className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800 transition-colors"
                >
                  Sign out and switch account
                </button>
              </SignOutButton>
            </div>
          </div>
        </div>
      ) : null}

      {blockedState === "unverified" ? (
        <div className="w-full max-w-md mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-2">
              <p className="font-semibold">Email Verification Required</p>
              <p className="text-xs text-amber-800 leading-relaxed">
                Please verify your email address before using your Hemoflow
                account (BR-02).
              </p>
              <SignOutButton redirectUrl="/sign-in">
                <button
                  type="button"
                  className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800 transition-colors"
                >
                  Sign out
                </button>
              </SignOutButton>
            </div>
          </div>
        </div>
      ) : null}

      {blockedState === "unregistered" ? (
        <div className="w-full max-w-md mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-2">
              <p className="font-semibold">Hemoflow Profile Not Linked</p>
              <p className="text-xs text-amber-800 leading-relaxed">
                Your Clerk session is active, but no matching Hemoflow account
                was found in the database. Complete your onboarding profile
                below, or sign out to use a seeded demo account.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/register"
                  className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800 transition-colors"
                >
                  Complete Registration →
                </Link>
                <SignOutButton redirectUrl="/sign-in">
                  <button
                    type="button"
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
                  >
                    Sign out
                  </button>
                </SignOutButton>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {session.state === "UNAUTHENTICATED" ? (
        <SignIn
          routing="path"
          path="/sign-in"
          fallbackRedirectUrl="/portal"
        />
      ) : null}
    </div>
  );
}

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="h-16 border-b border-slate-200 bg-white px-6 flex items-center justify-between">
        <HemoflowLogo />
        <span className="text-xs text-slate-500">
          Secure Portal Authentication
        </span>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-10 grid gap-8 lg:grid-cols-12 items-start">
        <Suspense
          fallback={
            <div className="lg:col-span-7 flex justify-center py-12 text-sm text-slate-500">
              Loading sign-in...
            </div>
          }
        >
          <SignInContent searchParams={searchParams} />
        </Suspense>

        <aside className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div>
            <h1 className="text-sm font-semibold text-slate-900">
              Seeded Demo Accounts (Release 1)
            </h1>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              Each user has exactly one server-enforced role and routes
              automatically to their authorized portal after sign-in.
            </p>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {DEMO_ACCOUNTS.map((acct) => (
              <div
                key={acct.email}
                className="px-3.5 py-2.5 bg-slate-50/60 flex flex-col gap-0.5"
              >
                <span className="text-xs font-medium text-slate-800">
                  {acct.role}
                </span>
                <span className="text-xs font-mono text-slate-500">
                  {acct.email}
                </span>
              </div>
            ))}
          </div>
        </aside>
      </main>
    </div>
  );
}
