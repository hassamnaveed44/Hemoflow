"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import {
  Activity,
  Building2,
  ClipboardCheck,
  Droplets,
  HeartHandshake,
  LayoutDashboard,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { Role } from "@prisma/client";
import { HemoflowLogo } from "./hemoflow-logo";
import { cn, ROLE_LABELS } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: "dashboard" | "profile" | "requests" | "inventory" | "verification" | "accounts" | "new-request";
  upcoming?: boolean;
}

function getNavForRole(role: Role): NavItem[] {
  switch (role) {
    case "INDIVIDUAL":
      return [
        { label: "Dashboard", href: "/donor", icon: "dashboard" },
        { label: "Donor Profile", href: "/donor/profile", icon: "profile", upcoming: true },
        { label: "New Request", href: "/donor/requests/new", icon: "new-request", upcoming: true },
      ];
    case "HOSPITAL_ADMIN":
    case "BLOOD_BANK_ADMIN":
      return [
        { label: "Facility Overview", href: "/facility", icon: "dashboard" },
        { label: "Unit Inventory", href: "/facility/inventory", icon: "inventory", upcoming: true },
        { label: "Incoming Requests", href: "/facility/requests", icon: "requests", upcoming: true },
        { label: "Request Another Facility", href: "/facility/requests/new", icon: "new-request", upcoming: true },
      ];
    case "PLATFORM_ADMIN":
      return [
        { label: "Platform Overview", href: "/admin", icon: "dashboard" },
        { label: "Verification Queue", href: "/admin/verification", icon: "verification", upcoming: true },
        { label: "Accounts & Audit", href: "/admin/accounts", icon: "accounts", upcoming: true },
      ];
  }
}

function NavIcon({ name, className }: { name: NavItem["icon"]; className?: string }) {
  switch (name) {
    case "dashboard":
      return <LayoutDashboard className={className} />;
    case "profile":
      return <HeartHandshake className={className} />;
    case "inventory":
      return <Droplets className={className} />;
    case "requests":
      return <Activity className={className} />;
    case "new-request":
      return <Building2 className={className} />;
    case "verification":
      return <ClipboardCheck className={className} />;
    case "accounts":
      return <Users className={className} />;
  }
}

export interface PortalShellProps {
  actorName: string;
  actorEmail: string;
  role: Role;
  facilityBadge?: string | null;
  children: React.ReactNode;
}

export function PortalShell({
  actorName,
  actorEmail,
  role,
  facilityBadge,
  children,
}: PortalShellProps) {
  const pathname = usePathname();
  const navItems = getNavForRole(role);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 bg-white">
        <div className="flex h-16 items-center justify-between px-5 border-b border-slate-100">
          <HemoflowLogo href={navItems[0]?.href ?? "/"} />
        </div>

        <div className="p-4 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{ROLE_LABELS[role]}</span>
            </div>
            <p className="mt-1.5 text-sm font-medium text-slate-900 truncate">
              {actorName}
            </p>
            <p className="text-xs text-slate-500 truncate">{actorEmail}</p>
            {facilityBadge ? (
              <p className="mt-2 inline-flex items-center rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 border border-slate-200">
                {facilityBadge}
              </p>
            ) : null}
          </div>

          <nav className="space-y-1" aria-label="Portal navigation">
            {navItems.map((item) => {
              const active = pathname === item.href;
              if (item.upcoming) {
                return (
                  <div
                    key={item.href}
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-400 cursor-not-allowed"
                    title="Scheduled in an upcoming vertical slice"
                  >
                    <span className="flex items-center gap-2.5">
                      <NavIcon name={item.icon} className="h-4 w-4" />
                      <span>{item.label}</span>
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                      Next
                    </span>
                  </div>
                );
              }

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150",
                    active
                      ? "bg-rose-50 text-rose-800 border border-rose-200/70"
                      : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                  )}
                >
                  <NavIcon name={item.icon} className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-slate-200 bg-white px-6 flex items-center justify-between">
          <div className="text-xs font-medium text-slate-500">
            Release 1 Core · Server-Side RBAC Active
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-slate-500">
              {actorName}
            </span>
            <UserButton />
          </div>
        </header>

        <main className="flex-1 p-6 md:p-8 max-w-6xl w-full mx-auto animate-fade-slide">
          {children}
        </main>
      </div>
    </div>
  );
}
