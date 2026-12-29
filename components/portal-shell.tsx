"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import {
  Activity,
  Bell,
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
  icon:
    | "dashboard"
    | "profile"
    | "requests"
    | "inventory"
    | "verification"
    | "accounts"
    | "new-request"
    | "notifications";
  upcoming?: boolean;
}

function getNavForRole(role: Role): NavItem[] {
  const sharedNotifications: NavItem = {
    label: "Notifications",
    href: "/notifications",
    icon: "notifications",
  };

  switch (role) {
    case "INDIVIDUAL":
      return [
        { label: "Dashboard", href: "/donor", icon: "dashboard" },
        { label: "Donor Profile", href: "/donor/profile", icon: "profile" },
        { label: "New Request", href: "/donor/requests/new", icon: "new-request" },
        sharedNotifications,
      ];
    case "HOSPITAL_ADMIN":
    case "BLOOD_BANK_ADMIN":
      return [
        { label: "Facility Overview", href: "/facility", icon: "dashboard" },
        { label: "Unit Inventory", href: "/facility/inventory", icon: "inventory" },
        { label: "Incoming Requests", href: "/facility/requests", icon: "requests" },
        { label: "Request Another Facility", href: "/facility/requests/new", icon: "new-request" },
        sharedNotifications,
      ];
    case "PLATFORM_ADMIN":
      return [
        { label: "Platform Overview", href: "/admin", icon: "dashboard" },
        { label: "Verification Queue", href: "/admin/verification", icon: "verification" },
        { label: "Accounts & Audit", href: "/admin/accounts", icon: "accounts" },
        sharedNotifications,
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
    case "notifications":
      return <Bell className={className} />;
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
  const [unreadCount, setUnreadCount] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;

    const refreshUnread = async () => {
      try {
        const res = await fetch("/api/notifications?unread=true", {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled && typeof data.unreadCount === "number") {
          setUnreadCount(data.unreadCount);
        }
      } catch {
        // Ignore transient polling failures
      }
    };

    const initialTimer = setTimeout(() => {
      void refreshUnread();
    }, 0);
    const interval = setInterval(() => {
      void refreshUnread();
    }, 30_000);

    const handleUpdated = () => {
      void refreshUnread();
    };
    window.addEventListener("hemoflow:notifications-updated", handleUpdated);

    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(interval);
      window.removeEventListener(
        "hemoflow:notifications-updated",
        handleUpdated
      );
    };
  }, [pathname]);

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
                    "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150",
                    active
                      ? "bg-rose-50 text-rose-800 border border-rose-200/70"
                      : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <NavIcon name={item.icon} className="h-4 w-4" />
                    <span>{item.label}</span>
                  </span>
                  {item.icon === "notifications" && unreadCount > 0 ? (
                    <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-rose-700 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  ) : null}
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
          <div className="flex items-center gap-4">
            <Link
              href="/notifications"
              className="relative inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 ? (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-700 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              ) : null}
            </Link>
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
