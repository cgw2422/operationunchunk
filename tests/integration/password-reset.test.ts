import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import { db } from "@/lib/db";
import { captureEmailsForTests, emailConfigured } from "@/lib/email";
import { GENERIC_REQUEST_MESSAGE, requestPasswordReset, resetPasswordWithToken } from "@/lib/auth/password-reset";
import { verifyPassword } from "@/lib/auth/password";
import { sha256 } from "@/lib/crypto";
import { resetDb } from "./helpers";

let founderId: string;
let outbox: ReturnType<typeof captureEmailsForTests>;
let ipCounter = 0;
const ip = () => `test-ip-${++ipCounter}`;

function tokenFrom(text: string): string {
  const m = text.match(/reset-password#token=([A-Za-z0-9_-]+)/);
  if (!m) throw new Error("no token in email");
  return m[1];
}

beforeAll(async () => { founderId = (await resetDb()).id; });
beforeEach(async () => {
  outbox = captureEmailsForTests(true);
  await db.rateLimitBucket.deleteMany({});
  await db.passwordResetToken.deleteMany({});
});
afterAll(async () => { captureEmailsForTests(false); await db.$disconnect(); });

describe("password recovery", () => {
  it("reports email as not configured when no provider is set", () => {
    expect(emailConfigured()).toBe(false);
  });

  it("gives the same answer for known and unknown emails and only emails real accounts", async () => {
    const known = await requestPasswordReset("founder@example.test", ip());
    const unknown = await requestPasswordReset("nobody@example.test", ip());
    expect(known).toEqual({ ok: true, message: GENERIC_REQUEST_MESSAGE });
    expect(unknown).toEqual({ ok: true, message: GENERIC_REQUEST_MESSAGE });
    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe("founder@example.test");
    // Token is only in the URL fragment, never a query string.
    expect(outbox[0].text).toMatch(/\/reset-password#token=/);
    expect(outbox[0].text).not.toMatch(/\?token=/);
  });

  it("stores only a hash of the token, with a 30-minute expiry", async () => {
    await requestPasswordReset("founder@example.test", ip());
    const token = tokenFrom(outbox[0].text);
    const rows = await db.passwordResetToken.findMany({ where: { userId: founderId } });
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).toBe(sha256(token));
    expect(rows[0].tokenHash).not.toContain(token);
    const mins = (rows[0].expiresAt.getTime() - Date.now()) / 60000;
    expect(mins).toBeGreaterThan(29);
    expect(mins).toBeLessThanOrEqual(30.1);
  });

  it("resets the password once, signs out every session, and refuses reuse", async () => {
    await db.session.create({ data: { userId: founderId, tokenHash: sha256("some-session"), expiresAt: new Date(Date.now() + 86400000) } });
    await requestPasswordReset("founder@example.test", ip());
    const token = tokenFrom(outbox[0].text);
    expect(await resetPasswordWithToken(token, "a brand new password 1", ip())).toEqual({ ok: true });
    const u = await db.user.findUniqueOrThrow({ where: { id: founderId } });
    expect(await verifyPassword(u.passwordHash, "a brand new password 1")).toBe(true);
    expect(await db.session.count({ where: { userId: founderId } })).toBe(0);
    const again = await resetPasswordWithToken(token, "another new password 2", ip());
    expect(again.ok).toBe(false);
  });

  it("rejects expired tokens, wrong tokens and weak passwords", async () => {
    await requestPasswordReset("founder@example.test", ip());
    const token = tokenFrom(outbox[0].text);
    expect((await resetPasswordWithToken(token, "short", ip())).ok).toBe(false);
    expect((await resetPasswordWithToken("x".repeat(43), "a long enough password", ip())).ok).toBe(false);
    await db.passwordResetToken.updateMany({ where: { userId: founderId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const r = await resetPasswordWithToken(token, "a long enough password", ip());
    expect(r).toEqual({ ok: false, error: expect.stringMatching(/expired/) });
  });

  it("invalidates an older link when a new one is requested", async () => {
    await requestPasswordReset("founder@example.test", ip());
    await db.rateLimitBucket.deleteMany({});
    await requestPasswordReset("founder@example.test", ip());
    const [first, second] = [tokenFrom(outbox[0].text), tokenFrom(outbox[1].text)];
    expect((await resetPasswordWithToken(first, "a long enough password", ip())).ok).toBe(false);
    expect((await resetPasswordWithToken(second, "a long enough password", ip())).ok).toBe(true);
  });

  it("does not email suspended accounts", async () => {
    await db.user.update({ where: { id: founderId }, data: { status: "SUSPENDED" } });
    try {
      const r = await requestPasswordReset("founder@example.test", ip());
      expect(r.ok).toBe(true);
      expect(outbox).toHaveLength(0);
    } finally {
      await db.user.update({ where: { id: founderId }, data: { status: "ACTIVE" } });
    }
  });

  it("rate-limits silently per email (no account confirmation) and visibly per client", async () => {
    const key = ip();
    for (let i = 0; i < 3; i++) await requestPasswordReset("founder@example.test", key);
    const fourth = await requestPasswordReset("founder@example.test", key);
    expect(fourth).toEqual({ ok: true, message: GENERIC_REQUEST_MESSAGE });
    expect(outbox).toHaveLength(3);
    const k2 = ip();
    let last;
    for (let i = 0; i < 11; i++) last = await requestPasswordReset(`someone${i}@example.test`, k2);
    expect(last).toEqual({ ok: false, error: expect.stringMatching(/Too many/) });
  });
});
