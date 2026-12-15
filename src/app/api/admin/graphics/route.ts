// Live preview of a branded graphic (PNG). Admin-only; nothing is stored.
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";
import { renderGraphic, graphicSpec } from "@/lib/graphics";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = await getCurrentUser();
  if (!u || !(can(u, "articles.manage") || can(u, "newsletters.manage"))) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const rl = await rateLimit(`graphics:${u.id}`, 120, 60 * 60);
  if (!rl.ok) return NextResponse.json({ error: "Too many previews. Try again later." }, { status: 429 });
  const spec = new URL(req.url).searchParams.get("spec");
  let parsed: unknown;
  try { parsed = JSON.parse(spec ?? "{}"); } catch { return NextResponse.json({ error: "Bad spec" }, { status: 400 }); }
  const ok = graphicSpec.safeParse(parsed);
  if (!ok.success) return NextResponse.json({ error: ok.error.issues[0]?.message }, { status: 400 });
  const png = await renderGraphic(ok.data);
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" } });
}
