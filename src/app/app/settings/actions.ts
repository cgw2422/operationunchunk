"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { assertUser, endSession, getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { newMfaSecret, verifyMfaCode } from "@/lib/auth/mfa";
import { encryptSecret, decryptSecret } from "@/lib/crypto";
import { rateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { deleteAccount, AccountError } from "@/lib/account";

export type AcctState = { error?: string; ok?: string };

export async function changePasswordAction(_: AcctState, fd: FormData): Promise<AcctState> {
  const u = await assertUser();
  if (!(await rateLimit(`pw:${u.id}`, 5, 900)).ok) return { error: "Too many attempts. Try again in a few minutes." };
  const rec = await db.user.findUnique({ where: { id: u.id }, select: { passwordHash: true } });
  if (!(await verifyPassword(rec?.passwordHash, String(fd.get("current") || "")))) return { error: "Your current password is incorrect." };
  const next = String(fd.get("next") || "");
  const prob = passwordProblem(next);
  if (prob) return { error: prob };
  if (next !== String(fd.get("confirm") || "")) return { error: "The new passwords don't match." };
  await db.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(next) } });
  // Sign out every other device.
  const s = await getSession();
  await db.session.deleteMany({ where: { userId: u.id, NOT: { id: s?.sessionId } } });
  await audit(u.id, "auth.password_changed", "User", u.id);
  return { ok: "Password updated. Other devices were signed out." };
}

export async function startMfaAction() {
  const u = await assertUser();
  const rec = await db.user.findUnique({ where: { id: u.id }, select: { mfaEnabled: true } });
  if (rec?.mfaEnabled) return;
  await db.user.update({ where: { id: u.id }, data: { mfaSecretEnc: encryptSecret(newMfaSecret()) } });
  revalidatePath("/app/settings");
}

export async function confirmMfaAction(_: AcctState, fd: FormData): Promise<AcctState> {
  const u = await assertUser();
  if (!(await rateLimit(`mfa-setup:${u.id}`, 8, 600)).ok) return { error: "Too many attempts. Try again in a few minutes." };
  const rec = await db.user.findUnique({ where: { id: u.id }, select: { mfaSecretEnc: true, mfaEnabled: true } });
  if (!rec?.mfaSecretEnc || rec.mfaEnabled) return { error: "Start setup first." };
  if (!verifyMfaCode(decryptSecret(rec.mfaSecretEnc), String(fd.get("code") || ""))) return { error: "That code didn't match. Check your authenticator's clock and try again." };
  await db.user.update({ where: { id: u.id }, data: { mfaEnabled: true } });
  await audit(u.id, "auth.mfa_enabled", "User", u.id);
  revalidatePath("/app/settings");
  return { ok: "Two-step verification is on." };
}

export async function disableMfaAction(_: AcctState, fd: FormData): Promise<AcctState> {
  const u = await assertUser();
  if (!(await rateLimit(`mfa-off:${u.id}`, 5, 900)).ok) return { error: "Too many attempts. Try again later." };
  const rec = await db.user.findUnique({ where: { id: u.id }, select: { passwordHash: true, mfaSecretEnc: true, mfaEnabled: true } });
  if (!rec?.mfaEnabled || !rec.mfaSecretEnc) return { error: "Two-step verification isn't on." };
  if (!(await verifyPassword(rec.passwordHash, String(fd.get("password") || "")))) return { error: "Password incorrect." };
  if (!verifyMfaCode(decryptSecret(rec.mfaSecretEnc), String(fd.get("code") || ""))) return { error: "Code incorrect." };
  await db.user.update({ where: { id: u.id }, data: { mfaEnabled: false, mfaSecretEnc: null } });
  await audit(u.id, "auth.mfa_disabled", "User", u.id);
  revalidatePath("/app/settings");
  return { ok: "Two-step verification is off." };
}

export async function signOutEverywhereAction() {
  const u = await assertUser();
  await db.session.deleteMany({ where: { userId: u.id } });
  await audit(u.id, "auth.signout_all", "User", u.id);
  await endSession();
  redirect("/login");
}

export async function deleteAccountAction(_: AcctState, fd: FormData): Promise<AcctState> {
  const u = await assertUser();
  if (String(fd.get("confirm")) !== "DELETE") return { error: 'Type DELETE to confirm.' };
  const rec = await db.user.findUnique({ where: { id: u.id }, select: { passwordHash: true } });
  if (!(await verifyPassword(rec?.passwordHash, String(fd.get("password") || "")))) return { error: "Password incorrect." };
  try {
    await deleteAccount(u.id);
  } catch (e) {
    if (e instanceof AccountError) return { error: e.message };
    throw e;
  }
  await endSession();
  redirect("/");
}
