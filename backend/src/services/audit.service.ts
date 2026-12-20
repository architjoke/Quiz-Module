import { prisma } from "../lib/prisma.js";

export type AuditEntry = {
  actorId: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  beforeData?: unknown;
  afterData?: unknown;
  ipAddress?: string | null;
};

/** Persist a sensitive admin/system action. Failures are logged by callers if needed. */
export const recordAudit = async (entry: AuditEntry): Promise<void> => {
  await prisma.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      beforeData:
        entry.beforeData === undefined
          ? undefined
          : (entry.beforeData as object),
      afterData:
        entry.afterData === undefined ? undefined : (entry.afterData as object),
      ipAddress: entry.ipAddress ?? null,
    },
  });
};
