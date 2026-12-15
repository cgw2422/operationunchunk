// Password recovery.
//  - Tokens: 32 random bytes, sent once by email, stored only as a SHA-256 hash.
//  - Expire after RESET_TTL_MINUTES; single use (claimed atomically); older tokens die when a new one
//    is issued or the password changes.
//  - The link carries the token in the URL fragment (#token=…), which browsers never send to the server,
//    so it doesn't end up in access logs, analytics or Referer headers.
//  - Requests always get the same answer, so the form can't be used to discover which emails have accounts.
//  - A successful reset signs the account out everywhere. MFA stays on.
import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";
import { rateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { hashPassword, passwordProblem } from "./password";
import { emailConfigured, sendTransactionalEmail } from "@/lib/email";

export const RESET_TTL_MINUTES = 30;
export const GENERIC_REQUEST_MESSAGE = "If an account exists for that email, a reset link is on its way. It expires in 30 minutes. Check your spam folder if it doesn't arrive.";

function accountUrl(path: string) {
  const base = (process.env.ACCOUNT_URL || process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}

export type ResetRequestResult = { ok: true; message: string } | { ok: false; error: string };

export async function requestPasswordReset(rawEmail: string, clientKey: string): Promise<ResetRequestResult> {
  const email = rawEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return { ok: false, error: "Enter a valid email address." };
  const [ip, perEmail] = await Promise.all([rateLimit(`reset-ip:${clientKey}`, 10, 3600), rateLimit(`reset-email:${sha256(email)}`, 3, 3600)]);
  if (!ip.ok) return { ok: false, error: "Too many reset requests. Please wait an hour and try again." };
  // Per-email limit is silent so it can't be used to confirm an account exists.
  if (!perEmail.ok) return { ok: true, message: GENERIC_REQUEST_MESSAGE };

  await db.passwordResetToken.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const user = await db.user.findUnique({ where: { email }, select: { id: true, name: true, email: true, status: true, passwordHash: true } });
  if (!user || user.status !== "ACTIVE" || !user.passwordHash) return { ok: true, message: GENERIC_REQUEST_MESSAGE };

  const token = randomToken(32);
  await db.$transaction([
    db.passwordResetToken.deleteMany({ where: { userId: user.id } }),
    db.passwordResetToken.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_TTL_MINUTES * 60_000) } }),
  ]);
  const link = accountUrl(`/reset-password#token=${token}`);
  const sent = await sendTransactionalEmail({ to: user.email, subject: "Reset your Operation Unchunk password", html: resetEmailHtml(user.name, link), text: resetEmailText(user.name, link), tag: "password-reset" });
  await audit(user.id, sent.ok ? "auth.reset_requested" : "auth.reset_email_failed", "User", user.id, sent.ok ? { provider: sent.provider } : { provider: sent.provider, error: sent.error });
  if (!sent.ok) console.error(`[password-reset] email not sent: ${sent.error}`);
  return { ok: true, message: GENERIC_REQUEST_MESSAGE };
}

export type ResetResult = { ok: true } | { ok: false; error: string };

export async function resetPasswordWithToken(token: string, newPassword: string, clientKey: string): Promise<ResetResult> {
  const rl = await rateLimit(`reset-use:${clientKey}`, 20, 3600);
  if (!rl.ok) return { ok: false, error: "Too many attempts. Please wait an hour and try again." };
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return { ok: false, error: "This reset link is invalid or has expired. Request a new one." };
  const problem = passwordProblem(newPassword);
  if (problem) return { ok: false, error: problem };

  const rec = await db.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) }, include: { user: { select: { id: true, status: true } } } });
  if (!rec || rec.usedAt || rec.expiresAt < new Date() || rec.user.status !== "ACTIVE") {
    return { ok: false, error: "This reset link is invalid or has expired. Request a new one." };
  }
  const hash = await hashPassword(newPassword);
  const now = new Date();
  const done = await db.$transaction(async (tx) => {
    // Claim the token atomically so two simultaneous submissions can't both succeed.
    const claimed = await tx.passwordResetToken.updateMany({ where: { id: rec.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
    if (claimed.count !== 1) return false;
    await tx.user.update({ where: { id: rec.userId }, data: { passwordHash: hash } });
    await tx.passwordResetToken.deleteMany({ where: { userId: rec.userId, id: { not: rec.id } } });
    await tx.session.deleteMany({ where: { userId: rec.userId } });
    return true;
  });
  if (!done) return { ok: false, error: "This reset link is invalid or has expired. Request a new one." };
  await audit(rec.userId, "auth.password_reset", "User", rec.userId);
  return { ok: true };
}

export { emailConfigured };

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function resetEmailHtml(name: string, link: string) {
  const logo = accountUrl("/email/logo.png");
  return `<!doctype html><html><body style="margin:0;padding:0;background:#F5F0E6;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E6;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#FFFFFF;border-radius:8px;">
<tr><td align="center" style="background:#20231E;padding:24px;border-radius:8px 8px 0 0;"><img src="${logo}" width="180" alt="Operation Unchunk" style="display:block;width:180px;height:auto;border:0;" /></td></tr>
<tr><td style="padding:28px 28px 8px 28px;font-family:Arial,Helvetica,sans-serif;color:#20231E;font-size:16px;line-height:1.5;">
<p style="margin:0 0 14px 0;">Hi ${esc(name.split(" ")[0] || "there")},</p>
<p style="margin:0 0 14px 0;">Someone asked to reset the password for your Operation Unchunk account. If that was you, use the button below. The link works once and expires in ${RESET_TTL_MINUTES} minutes.</p>
</td></tr>
<tr><td align="center" style="padding:8px 28px 20px 28px;"><a href="${link}" style="display:inline-block;background:#F28C28;color:#20231E;font-family:Arial,Helvetica,sans-serif;font-weight:bold;font-size:15px;text-decoration:none;padding:14px 26px;border-radius:6px;text-transform:uppercase;letter-spacing:1px;">Reset my password</a></td></tr>
<tr><td style="padding:0 28px 28px 28px;font-family:Arial,Helvetica,sans-serif;color:#5E5749;font-size:13px;line-height:1.5;">
<p style="margin:0 0 10px 0;">If you didn't ask for this, you can ignore this email — your password won't change.</p>
<p style="margin:0;">Button not working? Copy this link into your browser:<br><span style="word-break:break-all;color:#556B2F;">${esc(link)}</span></p>
</td></tr></table></td></tr></table></body></html>`;
}

function resetEmailText(name: string, link: string) {
  return `Hi ${name.split(" ")[0] || "there"},

Someone asked to reset the password for your Operation Unchunk account. If that was you, open this link (it works once and expires in ${RESET_TTL_MINUTES} minutes):

${link}

If you didn't ask for this, ignore this email — your password won't change.

— Operation Unchunk`;
}
