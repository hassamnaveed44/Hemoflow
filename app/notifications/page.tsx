import { NotificationsClient } from "@/components/notifications-client";
import { PortalShell } from "@/components/portal-shell";
import { requirePortalActor } from "@/lib/auth";
import { listNotificationsForActor } from "@/lib/services/notification.service";

export default async function NotificationsPage() {
  const actor = await requirePortalActor([
    "INDIVIDUAL",
    "HOSPITAL_ADMIN",
    "BLOOD_BANK_ADMIN",
    "PLATFORM_ADMIN",
  ]);

  const { notifications, unreadCount } = await listNotificationsForActor(actor);

  const facilityBadge = actor.facility
    ? `${actor.facility.name} (${actor.facility.type === "BLOOD_BANK" ? "Blood Bank" : "Hospital"})`
    : null;

  return (
    <PortalShell
      actorName={actor.name}
      actorEmail={actor.email}
      role={actor.role}
      facilityBadge={facilityBadge}
    >
      <div className="space-y-6">
        <div className="border-b border-slate-200 pb-5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Notification Centre
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Role-scoped alerts for incoming blood requests, status updates, and
            facility verification decisions (BR-29, BR-30).
          </p>
        </div>

        <NotificationsClient
          initialNotifications={notifications.map((n) => ({
            id: n.id,
            type: n.type,
            title: n.title,
            message: n.message,
            link: n.link,
            readAt: n.readAt ? n.readAt.toISOString() : null,
            createdAt: n.createdAt.toISOString(),
          }))}
          initialUnreadCount={unreadCount}
        />
      </div>
    </PortalShell>
  );
}
