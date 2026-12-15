import { requirePermissionPage } from "@/lib/auth/session";
import { AdminHeader } from "@/components/admin/ui";
import { VideoForm } from "@/components/admin/VideoForm";

export const metadata = { title: "Add video" };
export default async function NewVideo() {
  await requirePermissionPage("articles.manage");
  return <div><AdminHeader title="Add video" back={{ href: "/admin/videos", label: "Videos" }} /><VideoForm v={{ title: "", description: null, platform: "TIKTOK", url: "", thumbnailId: null, publishedAt: null, category: null, tags: [], featured: false, showOnHomepage: true, isPublished: true, dayNumber: null, viewCount: null }} /></div>;
}
