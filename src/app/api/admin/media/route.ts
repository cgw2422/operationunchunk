// Admin media API: list PUBLIC library images (picker) and upload new public images.
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";
import { db } from "@/lib/db";
import { storeImage, MediaError } from "@/lib/media";
import { sameOrigin } from "@/lib/request";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

async function authorized() {
  const u = await getCurrentUser();
  return u && (can(u, "media.manage") || can(u, "articles.manage") || can(u, "newsletters.manage")) ? u : null;
}

export async function GET(req: Request) {
  const u = await authorized();
  if (!u) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.slice(0, 100);
  const items = await db.mediaAsset.findMany({
    where: { visibility: "PUBLIC", ...(q ? { OR: [{ alt: { contains: q, mode: "insensitive" } }, { caption: { contains: q, mode: "insensitive" } }, { folder: { equals: q.toLowerCase() } }, { tags: { has: q.toLowerCase() } }] } : {}) },
    orderBy: { createdAt: "desc" }, take: 60, select: { id: true, alt: true, width: true, height: true, kind: true, createdAt: true },
  });
  return NextResponse.json({ items }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Bad origin" }, { status: 403 });
  const u = await authorized();
  if (!u || !(can(u, "media.manage") || can(u, "articles.manage"))) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const fd = await req.formData();
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: "Choose an image." }, { status: 400 });
  try {
    const m = await storeImage(Buffer.from(await file.arrayBuffer()), file.type, { ownerId: u.id, visibility: "PUBLIC", kind: String(fd.get("kind") || "upload").slice(0, 30), alt: String(fd.get("alt") || "").slice(0, 300) || null, folder: String(fd.get("folder") || "").slice(0, 60) || null });
    await audit(u.id, "media.uploaded", "MediaAsset", m.id);
    return NextResponse.json({ item: { id: m.id, alt: m.alt, width: m.width, height: m.height } });
  } catch (e) {
    if (e instanceof MediaError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
