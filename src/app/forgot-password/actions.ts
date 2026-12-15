"use server";
import { headers } from "next/headers";
import { sha256 } from "@/lib/crypto";
import { requestPasswordReset, resetPasswordWithToken } from "@/lib/auth/password-reset";

async function clientKey() {
  const h = await headers();
  return sha256(`${process.env.SESSION_SECRET}:${h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local"}`).slice(0, 24);
}

export async function requestResetAction(_: unknown, fd: FormData): Promise<{ message?: string; error?: string }> {
  const r = await requestPasswordReset(String(fd.get("email") || ""), await clientKey());
  return r.ok ? { message: r.message } : { error: r.error };
}

export async function resetPasswordAction(token: string, password: string, confirm: string): Promise<{ ok: boolean; error?: string }> {
  if (password !== confirm) return { ok: false, error: "The two passwords don't match." };
  const r = await resetPasswordWithToken(token, password, await clientKey());
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}
