"use server";
import { revalidatePath } from "next/cache";
import { assertUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { storeImage } from "@/lib/media";
import { graphicSpec, renderGraphic, GRAPHIC_TEMPLATES } from "@/lib/graphics";

export async function saveGraphicAction(raw: unknown, opts: { issueId?: string | null; alt: string }): Promise<{ ok: boolean; id?: string; error?: string; message?: string }> {
  const u = await assertUser();
  if (!(can(u, "media.manage") && (can(u, "articles.manage") || can(u, "newsletters.manage")))) return { ok: false, error: "Your role can't save graphics." };
  const spec = graphicSpec.safeParse(raw);
  if (!spec.success) return { ok: false, error: spec.error.issues[0]?.message ?? "Invalid graphic." };
  const alt = opts.alt.trim().slice(0, 300) || `${GRAPHIC_TEMPLATES[spec.data.template]}: ${spec.data.title || spec.data.quote}`.slice(0, 300);
  const png = await renderGraphic(spec.data);
  const asset = await storeImage(png, "image/png", { ownerId: u.id, visibility: "PUBLIC", kind: spec.data.template === "cover" ? "newsletter_cover" : "social_graphic", alt, folder: spec.data.template === "cover" ? "Newsletter covers" : "Social graphics", tags: [spec.data.template, spec.data.size], skipProcessing: true, mimeType: "image/png" });
  let message = "Saved to the media library.";
  if (opts.issueId) {
    if (!can(u, "newsletters.manage")) return { ok: true, id: asset.id, message };
    const r = await db.newsletterIssue.updateMany({ where: { id: opts.issueId, status: "DRAFT" }, data: { coverImageId: asset.id } });
    message = r.count ? "Saved and set as the issue's cover image." : "Saved to the media library. (The issue is locked, so its cover wasn't changed — reopen it first.)";
    revalidatePath(`/admin/newsletters/${opts.issueId}`);
  }
  await audit(u.id, "graphic.create", "MediaAsset", asset.id, { template: spec.data.template, size: spec.data.size });
  return { ok: true, id: asset.id, message };
}

async function assertGraphicsUser() {
  const u = await assertUser();
  if (!(can(u, "media.manage") && (can(u, "articles.manage") || can(u, "newsletters.manage")))) return null;
  return u;
}

/** Saves the current generator settings as a reusable template (no text that changes per issue is required). */
export async function saveGraphicPresetAction(raw: unknown, name: string): Promise<{ ok: boolean; id?: string; error?: string }> {
  const u = await assertGraphicsUser();
  if (!u) return { ok: false, error: "Your role can't manage graphic templates." };
  const spec = graphicSpec.safeParse(raw);
  if (!spec.success) return { ok: false, error: spec.error.issues[0]?.message ?? "Invalid graphic." };
  const n = name.trim().slice(0, 80);
  if (!n) return { ok: false, error: "Give the template a name." };
  const p = await db.graphicPreset.create({ data: { name: n, spec: spec.data as never, createdById: u.id } });
  await audit(u.id, "graphic_preset.create", "GraphicPreset", p.id);
  revalidatePath("/admin/social");
  return { ok: true, id: p.id };
}

export async function deleteGraphicPresetAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const u = await assertGraphicsUser();
  if (!u) return { ok: false, error: "Your role can't manage graphic templates." };
  await db.graphicPreset.deleteMany({ where: { id } });
  await audit(u.id, "graphic_preset.delete", "GraphicPreset", id);
  revalidatePath("/admin/social");
  return { ok: true };
}
