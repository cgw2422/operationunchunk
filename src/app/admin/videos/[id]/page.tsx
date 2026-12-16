import { notFound } from "next/navigation";
import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader, Flash } from "@/components/admin/ui";
import { VideoForm } from "@/components/admin/VideoForm";
import { ConfirmButton } from "@/components/ui/client";
import { deleteVideoAction } from "../../actions";

export const metadata = { title: "Edit video" };
export default async function EditVideo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string }> }) {
  await requirePermissionPage("articles.manage");
  const v = await db.video.findUnique({ where: { id: (await params).id } });
  if (!v) notFound();
  return (
    <div>
      <AdminHeader title="Edit video" back={{ href: "/admin/videos", label: "Videos" }} actions={<form action={deleteVideoAction}><input type="hidden" name="id" value={v.id} /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message={v.source === "tiktok_api" ? "Delete this video? Synced TikTok videos are imported again on the next sync. Use Hide to keep one off the site." : "Delete this video?"}>Delete</ConfirmButton></form>} />
      <Flash msg={(await searchParams).msg} />
      <VideoForm v={{ ...v, publishedAt: v.publishedAt?.toISOString().slice(0, 10) ?? null }} />
    </div>
  );
}
