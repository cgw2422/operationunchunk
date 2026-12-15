"use server";
import { z } from "zod";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { actionClientKey } from "@/lib/request";

export type ContactState = { ok?: boolean; error?: string; fields?: Record<string, string> };
const schema = z.object({
  name: z.string().trim().min(1, "Please enter your name.").max(100),
  email: z.email("Please enter a valid email.").max(200),
  subject: z.string().trim().max(150).optional(),
  message: z.string().trim().min(5, "Please write a message.").max(5000),
});

export async function contactAction(_: ContactState, fd: FormData): Promise<ContactState> {
  const fields = { name: String(fd.get("name") ?? ""), email: String(fd.get("email") ?? ""), subject: String(fd.get("subject") ?? ""), message: String(fd.get("message") ?? "") };
  if (fd.get("website")) return { ok: true }; // honeypot: pretend success
  const rl = await rateLimit(`contact:${await actionClientKey()}`, 5, 3600);
  if (!rl.ok) return { error: "You've sent several messages recently. Please try again later.", fields };
  const p = schema.safeParse({ ...fields, subject: fields.subject || undefined });
  if (!p.success) return { error: p.error.issues[0].message, fields };
  await db.contactMessage.create({ data: { name: p.data.name, email: p.data.email.toLowerCase(), subject: p.data.subject ?? null, message: p.data.message } });
  return { ok: true };
}
