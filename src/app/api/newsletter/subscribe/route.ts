import { z } from "zod";
import { handleSignup } from "@/lib/newsletter/signup";
import { rateLimit } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";
import { clientKey, sameOrigin } from "@/lib/request";
import { recordEvent } from "@/lib/analytics";

const schema = z.object({
  email: z.string().trim().email().max(254),
  consent: z.literal(true),
  source: z.string().max(40).default("other"),
  website: z.string().max(0).optional().nullable(), // honeypot must be empty
  utm_source: z.string().max(100).nullable().optional(),
  utm_medium: z.string().max(100).nullable().optional(),
  utm_campaign: z.string().max(100).nullable().optional(),
});

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Invalid request." }, { status: 403 });
  const rl = await rateLimit(`signup:${await clientKey(req)}`, 8, 3600);
  if (!rl.ok) return Response.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const consentMissing = parsed.error.issues.some((i) => i.path[0] === "consent");
    return Response.json({ error: consentMissing ? "Please check the box to confirm you'd like to receive the newsletter." : "Please enter a valid email address." }, { status: 400 });
  }
  if (parsed.data.website) return Response.json({ ok: true, message: "Thanks!" }); // bot
  const s = await getSettings();
  await handleSignup({
    email: parsed.data.email,
    source: parsed.data.source,
    consentText: s.newsletter.consentText,
    utmSource: parsed.data.utm_source,
    utmMedium: parsed.data.utm_medium,
    utmCampaign: parsed.data.utm_campaign,
  });
  await recordEvent(req, { type: "signup", path: `/signup/${parsed.data.source}`, utmSource: parsed.data.utm_source, utmMedium: parsed.data.utm_medium, utmCampaign: parsed.data.utm_campaign });
  return Response.json({ ok: true, message: "Thanks for subscribing! Keep an eye on your inbox for The Daily UnChunk." });
}
