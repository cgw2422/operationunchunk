// Cookie-independent auth core (unit/integration testable).
import { db } from "../db";
import { randomToken, sha256 } from "../crypto";
import type { Permission } from "@/shared/permissions";

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days, sliding
export const MFA_PENDING_TTL_MS = 1000 * 60 * 10;

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  isFounder: boolean;
  roles: string[];
  permissions: Set<Permission>;
  mfaEnabled: boolean;
}

export interface SessionInfo {
  sessionId: string;
  mfaPending: boolean;
  user: AuthUser;
}

export async function createSessionRecord(userId: string, opts: { mfaPending?: boolean; userAgent?: string } = {}) {
  const token = randomToken(32);
  const ttl = opts.mfaPending ? MFA_PENDING_TTL_MS : SESSION_TTL_MS;
  await db.session.create({
    data: { tokenHash: sha256(token), userId, mfaPending: !!opts.mfaPending, expiresAt: new Date(Date.now() + ttl), userAgent: opts.userAgent?.slice(0, 300) },
  });
  return { token, expiresAt: new Date(Date.now() + ttl) };
}

export async function loadUser(userId: string): Promise<AuthUser | null> {
  const u = await db.user.findUnique({ where: { id: userId }, include: { roles: { include: { role: true } } } });
  if (!u || u.status !== "ACTIVE") return null;
  const permissions = new Set<Permission>();
  for (const r of u.roles) for (const p of r.role.permissions) permissions.add(p as Permission);
  return { id: u.id, email: u.email, name: u.name, isFounder: u.isFounder, roles: u.roles.map((r) => r.role.key), permissions, mfaEnabled: u.mfaEnabled };
}

export async function validateSessionToken(token: string | undefined | null): Promise<SessionInfo | null> {
  if (!token || token.length > 200) return null;
  const s = await db.session.findUnique({ where: { tokenHash: sha256(token) } });
  if (!s) return null;
  if (s.expiresAt.getTime() < Date.now()) {
    await db.session.delete({ where: { id: s.id } }).catch(() => {});
    return null;
  }
  const user = await loadUser(s.userId);
  if (!user) return null;
  // Sliding expiry, refreshed at most hourly.
  if (!s.mfaPending && Date.now() - s.lastSeenAt.getTime() > 3_600_000) {
    await db.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date(), expiresAt: new Date(Date.now() + SESSION_TTL_MS) } }).catch(() => {});
  }
  return { sessionId: s.id, mfaPending: s.mfaPending, user };
}

export async function revokeSession(token: string) {
  await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
}

export async function revokeAllSessions(userId: string) {
  await db.session.deleteMany({ where: { userId } });
}

export function can(user: AuthUser | null | undefined, perm: Permission): boolean {
  return !!user && user.permissions.has(perm);
}

export function canAccessAdmin(user: AuthUser | null | undefined): boolean {
  if (!user) return false;
  return ["articles.manage", "newsletters.manage", "settings.manage", "users.manage", "media.manage", "analytics.view", "integrations.manage"].some((p) =>
    user.permissions.has(p as Permission),
  );
}
