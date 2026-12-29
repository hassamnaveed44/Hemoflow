"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export function NotificationsClient({
  initialNotifications,
  initialUnreadCount,
}: {
  initialNotifications: NotificationItem[];
  initialUnreadCount: number;
}) {
  const router = useRouter();
  const [notifications, setNotifications] = useState(initialNotifications);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [filter, setFilter] = useState<"ALL" | "UNREAD">("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const visible = notifications.filter((n) =>
    filter === "UNREAD" ? n.readAt === null : true
  );

  async function markOneRead(notificationId: string) {
    setBusyId(notificationId);
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MARK_ONE_READ", notificationId }),
      });
      if (res.ok) {
        const data = await res.json();
        const now = new Date().toISOString();
        setNotifications((prev) =>
          prev.map((item) =>
            item.id === notificationId && !item.readAt
              ? { ...item, readAt: now }
              : item
          )
        );
        if (typeof data.unreadCount === "number") {
          setUnreadCount(data.unreadCount);
        }
        window.dispatchEvent(new Event("hemoflow:notifications-updated"));
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function markAllRead() {
    setMarkingAll(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MARK_ALL_READ" }),
      });
      if (res.ok) {
        const now = new Date().toISOString();
        setNotifications((prev) =>
          prev.map((item) => (item.readAt ? item : { ...item, readAt: now }))
        );
        setUnreadCount(0);
        window.dispatchEvent(new Event("hemoflow:notifications-updated"));
        router.refresh();
      }
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter("ALL")}
            className={cn(
              "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors",
              filter === "ALL"
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
            )}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("UNREAD")}
            className={cn(
              "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors",
              filter === "UNREAD"
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
            )}
          >
            Unread ({unreadCount})
          </button>
        </div>

        <button
          type="button"
          disabled={markingAll || unreadCount === 0}
          onClick={() => void markAllRead()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {markingAll ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <CheckCheck className="h-3.5 w-3.5 text-teal-700" />
          )}
          Mark all read
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-2">
          <Bell className="h-6 w-6 text-slate-300 mx-auto" />
          <p className="text-sm font-medium text-slate-700">
            {filter === "UNREAD"
              ? "You are all caught up"
              : "No notifications yet"}
          </p>
          <p className="text-xs text-slate-500">
            New blood requests, verification updates, and request status changes
            appear here (BR-29).
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((item) => {
            const isUnread = item.readAt === null;
            return (
              <div
                key={item.id}
                className={cn(
                  "rounded-xl border p-4 shadow-sm transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4",
                  isUnread
                    ? "border-rose-200 bg-rose-50/35"
                    : "border-slate-200 bg-white"
                )}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {isUnread ? (
                      <span
                        className="h-2 w-2 rounded-full bg-rose-700"
                        aria-label="Unread"
                      />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                    )}
                    <h3 className="text-sm font-semibold text-slate-900">
                      {item.title}
                    </h3>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                      {item.type}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {item.message}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {new Date(item.createdAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isUnread ? (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void markOneRead(item.id)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {busyId === item.id ? "..." : "Mark read"}
                    </button>
                  ) : null}

                  {item.link ? (
                    <Link
                      href={item.link}
                      onClick={() => {
                        if (isUnread) {
                          void markOneRead(item.id);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      Open
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
