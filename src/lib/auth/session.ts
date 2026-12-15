import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSessionRecord, revokeSession, validateSessionToken, can, canAccessAdmin, type AuthUser } from "./core";
import type { Permission } from "@/shared/permissions";

export const SESSION_COOKIE = "ou_session";

export const getSession = cache(async () => {
  const jar = await cookies();
  return validateSessionToken(jar.get(SESSION_COOKIE)?.value);
});

export async function getCurrentUser(): Promise<AuthUser | null> {
  const s = await getSession();
  return s && !s.mfaPending ? s.user : null;
}

export async function startSession(userId: string, mfaPending = false) {
  const h = await headers();
  const { token, expiresAt } = await createSessionRecord(userId, { mfaPending, userAgent: h.get("user-agent") ?? undefined });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    domain: process.env.COOKIE_DOMAIN || undefined,
  });
}

export async function endSession() {
  const jar = await cookies();
  const t = jar.get(SESSION_COOKIE)?.value;
  if (t) await revokeSession(t);
  jar.set(SESSION_COOKIE, "", { path: "/", expires: new Date(0), domain: process.env.COOKIE_DOMAIN || undefined });
}

/** Require a fully authenticated user (MFA completed). Redirects to /login otherwise. */
export async function requireUser(next?: string): Promise<AuthUser> {
  const s = await getSession();
  if (!s) redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  if (s.mfaPending) redirect("/login/mfa");
  return s.user;
}

/** For server actions / route handlers: throw instead of redirect. */
export async function assertUser(): Promise<AuthUser> {
  const s = await getSession();
  if (!s || s.mfaPending) throw new AuthError("Not signed in", 401);
  return s.user;
}

export async function assertPermission(perm: Permission): Promise<AuthUser> {
  const u = await assertUser();
  if (!can(u, perm)) throw new AuthError("Forbidden", 403);
  return u;
}

/** Personal tracking access: user must hold tracking.own. Data queries are then scoped to u.id. */
export async function assertTracker(): Promise<AuthUser> {
  return assertPermission("tracking.own");
}

export async function requirePermissionPage(perm: Permission, next = "/admin"): Promise<AuthUser> {
  const u = await requireUser(next);
  if (!can(u, perm)) redirect("/admin/forbidden");
  return u;
}

export async function requireAdminPage(next = "/admin"): Promise<AuthUser> {
  const u = await requireUser(next);
  if (!canAccessAdmin(u)) redirect("/");
  return u;
}

export async function requireTrackerPage(next = "/app"): Promise<AuthUser> {
  const u = await requireUser(next);
  if (!can(u, "tracking.own")) redirect("/");
  return u;
}

export class AuthError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}
