import { db } from "@/lib/db";
import { storage } from "@/lib/storage";
import { verifySignedPrivate } from "@/lib/media";
import { getCurrentUser } from "@/lib/auth/session";

// PRIVATE media: requires a valid, unexpired signature AND the signed-in owner.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const url = new URL(req.url);
  if (!verifySignedPrivate(id, url.searchParams.get("e"), url.searchParams.get("s"))) return new Response("Not found", { status: 404 });
  const user = await getCurrentUser();
  if (!user) return new Response("Not found", { status: 404 });
  const asset = await db.mediaAsset.findFirst({ where: { id, ownerId: user.id }, select: { storageKey: true, mimeType: true } });
  if (!asset) return new Response("Not found", { status: 404 });
  const buf = await storage().get(asset.storageKey);
  if (!buf) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": asset.mimeType, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex" },
  });
}
