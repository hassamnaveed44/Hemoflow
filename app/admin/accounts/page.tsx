import { AccountsAuditClient } from "@/components/accounts-audit-client";
import { PortalShell } from "@/components/portal-shell";
import { requirePortalActor } from "@/lib/auth";
import {
  listAccountsForAdmin,
  listAuditLogsForAdmin,
} from "@/lib/services/admin.service";

export default async function AdminAccountsPage() {
  const actor = await requirePortalActor(["PLATFORM_ADMIN"]);

  const [accounts, audits] = await Promise.all([
    listAccountsForAdmin(),
    listAuditLogsForAdmin({ limit: 50 }),
  ]);

  return (
    <PortalShell
      actorName={actor.name}
      actorEmail={actor.email}
      role={actor.role}
    >
      <div className="space-y-6">
        <div className="border-b border-slate-200 pb-5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Accounts &amp; Audit Trail
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage account activation status (BR-06) and inspect the append-only
            audit trail of sensitive actions.
          </p>
        </div>

        <AccountsAuditClient
          currentActorId={actor.id}
          initialAccounts={accounts.map((a) => ({
            ...a,
            createdAt: a.createdAt.toISOString(),
          }))}
          initialAudits={audits.map((log) => ({
            id: log.id,
            action: log.action,
            entity: log.entity,
            entityId: log.entityId,
            details: log.details,
            timestamp: log.timestamp.toISOString(),
            user: log.user,
          }))}
        />
      </div>
    </PortalShell>
  );
}
