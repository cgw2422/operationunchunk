import { db } from "@/lib/db";
import { storage } from "@/lib/storage";

// Serves PUBLIC media only. Private assets return 404 here (no existence leak).
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return new Response("Not found", { status: 404 });
  const asset = await db.mediaAsset.findUnique({ where: { id }, select: { visibility: true, storageKey: true, mimeType: true } });
  if (!asset || asset.visibility !== "PUBLIC") return new Response("Not found", { status: 404 });
  const buf = await storage().get(asset.storageKey);
  if (!buf) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": asset.mimeType,
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}
