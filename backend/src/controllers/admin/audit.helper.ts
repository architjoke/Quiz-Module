import type { Request } from "express";
import { recordAudit } from "../../services/audit.service.js";
import { requireUser } from "../../utils/request.utils.js";

export interface AdminAuditInput {
  action: string;
  entityType: string;
  entityId?: string | null;
  beforeData?: unknown;
  afterData?: unknown;
}

/** Records an admin write with the authenticated actor and request IP. */
export const auditAdminAction = (req: Request, input: AdminAuditInput) =>
  recordAudit({
    actorId: requireUser(req).id,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    beforeData: input.beforeData,
    afterData: input.afterData,
    ipAddress: req.ip ?? null,
  });
