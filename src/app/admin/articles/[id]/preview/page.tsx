import Link from "next/link";
import { requirePermissionPage } from "@/lib/auth/session";
import { AdminHeader } from "@/components/admin/ui";
import { PreviewFrame } from "@/components/admin/PreviewFrame";

export const metadata = { title: "Preview" };

export default async function Preview({ params }: { params: Promise<{ id: string }> }) {
  await requirePermissionPage("articles.manage");
  const { id } = await params;
  return (
    <div>
      <AdminHeader title="Preview" back={{ href: `/admin/articles/${id}`, label: "Back to editor" }} actions={<Link href={`/preview/articles/${id}`} target="_blank" className="btn btn-outline btn-sm">Open full page</Link>} />
      <PreviewFrame src={`/preview/articles/${id}`} />
    </div>
  );
}
