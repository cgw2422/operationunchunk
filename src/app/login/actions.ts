"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/password";
import { endSession, getSession, startSession } from "@/lib/auth/session";
import { verifyMfaCode } from "@/lib/auth/mfa";
import { decryptSecret, sha256 } from "@/lib/crypto";
import { rateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { canAccessAdmin } from "@/lib/auth/core";

function safeNext(n: unknown): string {
  const s = typeof n === "string" ? n : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "";
}

async function ipKey() {
  const h = await headers();
  return sha256(`${process.env.SESSION_SECRET}:${h.get("x-forwarded-for")?.split(",")[0] ?? "local"}`).slice(0, 24);
}

export async function loginAction(_: unknown, fd: FormData): Promise<{ error?: string }> {
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const password = String(fd.get("password") || "");
  const next = safeNext(fd.get("next"));
  const k = await ipKey();
  const [a, b] = await Promise.all([rateLimit(`login-ip:${k}`, 20, 900), rateLimit(`login-email:${sha256(email)}`, 8, 900)]);
  if (!a.ok || !b.ok) return { error: "Too many sign-in attempts. Please wait 15 minutes and try again." };
  const user = await db.user.findUnique({ where: { email } });
  const ok = await verifyPassword(user?.passwordHash, password);
  if (!user || !ok || user.status !== "ACTIVE") {
    await audit(user?.id ?? null, "auth.login_failed", "User", user?.id);
    return { error: "That email and password don't match." };
  }
  if (user.mfaEnabled) {
    await startSession(user.id, true);
    redirect(`/login/mfa${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  }
  await startSession(user.id);
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit(user.id, "auth.login", "User", user.id);
  redirect(next || (await defaultHome()));
}

async function defaultHome() {
  const s = await getSession();
  if (s?.user.permissions.has("tracking.own")) return "/app";
  if (s && canAccessAdmin(s.user)) return "/admin";
  return "/";
}

export async function mfaAction(_: unknown, fd: FormData): Promise<{ error?: string }> {
  const s = await getSession();
  if (!s || !s.mfaPending) redirect("/login");
  const rl = await rateLimit(`mfa:${s.sessionId}`, 6, 600);
  if (!rl.ok) {
    await endSession();
    return { error: "Too many attempts. Please sign in again." };
  }
  const u = await db.user.findUniqueOrThrow({ where: { id: s.user.id } });
  if (!u.mfaSecretEnc || !verifyMfaCode(decryptSecret(u.mfaSecretEnc), String(fd.get("code") || ""))) return { error: "That code didn't work. Try the current code from your authenticator app." };
  await db.session.delete({ where: { id: s.sessionId } });
  await startSession(u.id);
  await db.user.update({ where: { id: u.id }, data: { lastLoginAt: new Date() } });
  await audit(u.id, "auth.login_mfa", "User", u.id);
  const next = safeNext(fd.get("next"));
  redirect(next || "/app");
}

export async function logoutAction() {
  const s = await getSession();
  if (s) await audit(s.user.id, "auth.logout", "User", s.user.id);
  await endSession();
  redirect("/login");
}
