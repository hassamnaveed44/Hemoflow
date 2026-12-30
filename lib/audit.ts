import type { Prisma, PrismaClient } from "@prisma/client";
import { db } from "./db";

export interface AuditEntryInput {
  userId?: string | null;
  action: string;
  entity: string;
  entityId: string;
  details?: Prisma.InputJsonValue;
}

/**
 * Writes an append-only audit trail entry. Accepts an optional Prisma transaction client.
 */
export async function recordAuditLog(
  input: AuditEntryInput,
  client: Prisma.TransactionClient | PrismaClient = db
) {
  return client.auditLog.create({
    data: {
      userId: input.userId ?? null,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId,
      details: input.details,
    },
  });
}
