import { z } from "zod";
import { recordEvent } from "@/lib/analytics";
import { rateLimit } from "@/lib/rate-limit";
import { clientKey } from "@/lib/request";

const schema = z.object({
  path: z.string().max(300),
  referrer: z.string().max(500).nullable().optional(),
  utm_source: z.string().max(100).nullable().optional(),
  utm_medium: z.string().max(100).nullable().optional(),
  utm_campaign: z.string().max(100).nullable().optional(),
});

export async function POST(req: Request) {
  const p = schema.safeParse(await req.json().catch(() => null));
  if (!p.success) return new Response(null, { status: 204 });
  if (/^\/(app|admin|login|setup|api)/.test(p.data.path)) return new Response(null, { status: 204 });
  const rl = await rateLimit(`pv:${await clientKey(req)}`, 300, 3600);
  if (!rl.ok) return new Response(null, { status: 204 });
  await recordEvent(req, { type: "pageview", path: p.data.path, referrer: p.data.referrer, utmSource: p.data.utm_source, utmMedium: p.data.utm_medium, utmCampaign: p.data.utm_campaign });
  return new Response(null, { status: 204 });
}
