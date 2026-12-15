"use server";
import { redirect } from "next/navigation";
import { createFounder, founderExists } from "@/lib/founder";
import { safeEqual } from "@/lib/crypto";
import { startSession } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";
import { db } from "@/lib/db";
import { seedBaseline } from "@/lib/seed/baseline";

export async function setupFounderAction(_: unknown, fd: FormData): Promise<{ error?: string }> {
  const rl = await rateLimit("setup", 10, 3600);
  if (!rl.ok) return { error: "Too many attempts." };
  const expected = process.env.SETUP_TOKEN;
  if (!expected) return { error: "Web setup is disabled. Set SETUP_TOKEN or run `npm run setup:founder`." };
  if (!safeEqual(String(fd.get("token") || ""), expected)) return { error: "Setup token is incorrect." };
  if (await founderExists()) return { error: "A founder account already exists." };
  if (fd.get("adult") !== "on") return { error: "Please confirm you are 18 or older." };
  if (String(fd.get("password")) !== String(fd.get("confirm"))) return { error: "Passwords don't match." };
  let userId: string;
  try {
    await seedBaseline(db);
    const u = await createFounder({ email: String(fd.get("email") || ""), name: String(fd.get("name") || ""), password: String(fd.get("password") || ""), timezone: String(fd.get("timezone") || "") });
    userId = u.id;
  } catch (e) {
    return { error: (e as Error).message };
  }
  await startSession(userId);
  redirect("/app/setup");
}
