import Link from "next/link";
import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader, Flash, Table } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { PLATFORM_NAME } from "@/components/site/cards";

export const metadata = { title: "Videos" };

export default async function VideosAdmin({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requirePermissionPage("articles.manage");
  const { msg } = await searchParams;
  const vids = await db.video.findMany({ orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }] });
  return (
    <div>
      <AdminHeader title="Videos" description="Add links to your TikTok (and other) videos. View counts are optional and only shown when you enter a number you verified on the platform." actions={<Link href="/admin/videos/new" className="btn btn-primary btn-sm">Add video</Link>} />
      <Flash msg={msg} />
      <Table head={["Title", "Platform", "Status", "Views"]} empty={vids.length ? undefined : "No videos yet."}>
        {vids.map((v) => (
          <tr key={v.id}><td className="px-3 py-2"><Link className="font-semibold hover:underline" href={`/admin/videos/${v.id}`}>{v.title}</Link>{v.featured && <Badge tone="orange">featured</Badge>}</td><td className="px-3 py-2">{PLATFORM_NAME[v.platform]}</td><td className="px-3 py-2"><Badge tone={v.isPublished ? "green" : "stone"}>{v.isPublished ? "published" : "hidden"}</Badge></td><td className="px-3 py-2 text-xs">{v.viewCount != null ? `${v.viewCount.toLocaleString()} (as of ${v.viewCountAsOf?.toLocaleDateString()})` : "—"}</td></tr>
        ))}
      </Table>
    </div>
  );
}
