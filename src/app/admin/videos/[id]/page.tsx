import { notFound } from "next/navigation";
import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader } from "@/components/admin/ui";
import { VideoForm } from "@/components/admin/VideoForm";
import { ConfirmButton } from "@/components/ui/client";
import { deleteVideoAction } from "../../actions";

export const metadata = { title: "Edit video" };
export default async function EditVideo({ params }: { params: Promise<{ id: string }> }) {
  await requirePermissionPage("articles.manage");
  const v = await db.video.findUnique({ where: { id: (await params).id } });
  if (!v) notFound();
  return (
    <div>
      <AdminHeader title="Edit video" back={{ href: "/admin/videos", label: "Videos" }} actions={<form action={deleteVideoAction}><input type="hidden" name="id" value={v.id} /><ConfirmButton className="btn btn-ghost btn-sm text-danger" message="Delete this video?">Delete</ConfirmButton></form>} />
      <VideoForm v={{ ...v, publishedAt: v.publishedAt?.toISOString().slice(0, 10) ?? null }} />
    </div>
  );
}
