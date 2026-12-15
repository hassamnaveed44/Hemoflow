import { Suspense } from "react";
import { SignUp } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { HemoflowLogo } from "@/components/hemoflow-logo";
import { RegisterOnboardingForm } from "@/components/register-onboarding-form";
import { resolveSession } from "@/lib/auth";
import { getPortalPathForRole } from "@/lib/utils";

async function RegisterContent() {
  const session = await resolveSession();

  if (session.state === "ACTIVE") {
    redirect(getPortalPathForRole(session.actor.role));
  }
  if (session.state === "SUSPENDED") {
    redirect("/sign-in?status=suspended");
  }
  if (session.state === "EMAIL_UNVERIFIED") {
    redirect("/sign-in?status=unverified");
  }

  if (session.state === "UNREGISTERED") {
    return (
      <div className="lg:col-span-8">
        <RegisterOnboardingForm verifiedEmail={session.email} />
      </div>
    );
  }

  return (
    <div className="lg:col-span-7 flex flex-col items-center">
      <SignUp
        routing="path"
        path="/register"
        fallbackRedirectUrl="/register"
        signInUrl="/sign-in"
      />
    </div>
  );
}

export default function RegisterPage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="h-16 border-b border-slate-200 bg-white px-6 flex items-center justify-between">
        <HemoflowLogo />
        <span className="text-xs text-slate-500">Account Onboarding</span>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-10 grid gap-8 lg:grid-cols-12 items-start">
        <Suspense
          fallback={
            <div className="lg:col-span-7 flex justify-center py-12 text-sm text-slate-500">
              Loading registration...
            </div>
          }
        >
          <RegisterContent />
        </Suspense>

        <aside className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-700">
            <ShieldCheck className="h-4 w-4" />
            <span>Two-Step Onboarding</span>
          </div>

          <ol className="space-y-3 text-xs text-slate-600 leading-relaxed">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
              <span>
                <strong>Step 1 — Verify Email:</strong> Create and verify your
                email credentials with Clerk (BR-02).
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
              <span>
                <strong>Step 2 — Role &amp; Licence:</strong> Select Individual,
                Hospital Admin, or Blood Bank Admin. Facilities remain Pending
                until approved by a Platform Admin (BR-03).
              </span>
            </li>
          </ol>
        </aside>
      </main>
    </div>
  );
}
