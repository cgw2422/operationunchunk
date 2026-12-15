import { db } from "@/lib/db";
import { storage } from "@/lib/storage";
import { mediaVariant } from "@/lib/media";
import { isMediaWidth } from "@/shared/media-url";

// Serves PUBLIC media only. Private assets return 404 here (no existence leak).
// ?w=<width> returns a resized WebP (see MEDIA_WIDTHS); other widths are refused.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return new Response("Not found", { status: 404 });
  const wParam = new URL(req.url).searchParams.get("w");
  const w = wParam === null ? null : Number(wParam);
  if (w !== null && !isMediaWidth(w)) return new Response("Unsupported width", { status: 400 });
  const asset = await db.mediaAsset.findUnique({ where: { id }, select: { visibility: true, storageKey: true, mimeType: true } });
  if (!asset || asset.visibility !== "PUBLIC") return new Response("Not found", { status: 404 });
  const buf = w !== null && isMediaWidth(w) ? await mediaVariant(asset, w) : await storage().get(asset.storageKey);
  if (!buf) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": w !== null ? "image/webp" : asset.mimeType,
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}
