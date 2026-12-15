import { db } from "./db";

/** Audit log. NEVER put private tracking values, journal text, health data or secrets in metadata. */
export async function audit(actorId: string | null, action: string, entityType?: string, entityId?: string, metadata?: Record<string, unknown>) {
  try {
    await db.auditLog.create({ data: { actorId, action, entityType, entityId, metadata: (metadata ?? undefined) as never } });
  } catch (e) {
    console.error("[audit] failed to write audit log", action, (e as Error).message);
  }
}
