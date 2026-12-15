import Link from "next/link";
import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/env";
import { AdminHeader, Table, STATUS_TONE } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { CopyButton } from "@/components/ui/client";
import { Pagination } from "@/components/site/PageParts";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Articles" };
const STATUSES = ["DRAFT", "SCHEDULED", "PUBLISHED", "UNPUBLISHED", "ARCHIVED"];
const TYPES: Record<string, string> = { ARTICLE: "Article", MISSION_LOG: "Mission log", DEVOTIONAL: "Devotional", RECIPE: "Recipe", WEEKLY_DEBRIEF: "Weekly debrief", MONTHLY_RECAP: "Monthly recap" };

export default async function ArticlesAdmin({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; type?: string; category?: string; page?: string }> }) {
  await requirePermissionPage("articles.manage");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.ArticleWhereInput = {
    ...(sp.q ? { OR: [{ title: { contains: sp.q, mode: "insensitive" } }, { slug: { contains: sp.q, mode: "insensitive" } }] } : {}),
    ...(STATUSES.includes(sp.status ?? "") ? { status: sp.status as never } : {}),
    ...(TYPES[sp.type ?? ""] ? { type: sp.type as never } : {}),
    ...(sp.category ? { categories: { some: { category: { slug: sp.category } } } } : {}),
  };
  const [items, total, cats] = await Promise.all([
    db.article.findMany({ where, orderBy: { updatedAt: "desc" }, skip: (page - 1) * 25, take: 25, select: { id: true, title: true, slug: true, status: true, type: true, publishedAt: true, scheduledAt: true, updatedAt: true, dayNumber: true, isDevSeed: true } }),
    db.article.count({ where }),
    db.category.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  const qs = (p: number) => `/admin/articles?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(sp.status ? { status: sp.status } : {}), ...(sp.type ? { type: sp.type } : {}), ...(sp.category ? { category: sp.category } : {}), page: String(p) })}`;
  return (
    <div>
      <AdminHeader title="Articles" description="Every article has a permanent URL at /articles/[slug]. Changing the slug of a published article automatically redirects the old link." actions={<Link href="/admin/articles/new" className="btn btn-primary btn-sm">New article</Link>} />
      <form className="mb-4 flex flex-wrap items-end gap-2">
        <div className="field"><label className="label" htmlFor="q">Search</label><input id="q" name="q" defaultValue={sp.q} className="input" /></div>
        <div className="field"><label className="label" htmlFor="st">Status</label><select id="st" name="status" defaultValue={sp.status ?? ""} className="input"><option value="">Any</option>{STATUSES.map((s) => <option key={s} value={s}>{s.toLowerCase()}</option>)}</select></div>
        <div className="field"><label className="label" htmlFor="ty">Type</label><select id="ty" name="type" defaultValue={sp.type ?? ""} className="input"><option value="">Any</option>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="field"><label className="label" htmlFor="ca">Category</label><select id="ca" name="category" defaultValue={sp.category ?? ""} className="input"><option value="">Any</option>{cats.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}</select></div>
        <button className="btn btn-dark">Filter</button>
      </form>
      <Table head={["Title", "Type", "Status", "Date", "Link"]} empty={items.length ? undefined : "No articles match."}>
        {items.map((a) => (
          <tr key={a.id}>
            <td className="px-3 py-2"><Link href={`/admin/articles/${a.id}`} className="font-semibold hover:underline">{a.title}</Link>{a.isDevSeed && <Badge tone="red">dev seed</Badge>}<div className="text-xs text-stone-700">/articles/{a.slug}</div></td>
            <td className="px-3 py-2">{TYPES[a.type]}{a.dayNumber ? ` · Day ${a.dayNumber}` : ""}</td>
            <td className="px-3 py-2"><Badge tone={STATUS_TONE[a.status]}>{a.status.toLowerCase()}</Badge></td>
            <td className="whitespace-nowrap px-3 py-2 text-xs">{a.status === "SCHEDULED" && a.scheduledAt ? `Scheduled ${a.scheduledAt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}` : a.publishedAt ? `Published ${a.publishedAt.toLocaleDateString("en-US", { dateStyle: "medium" })}` : `Edited ${a.updatedAt.toLocaleDateString("en-US", { dateStyle: "medium" })}`}</td>
            <td className="px-3 py-2">{a.status === "PUBLISHED" ? <CopyButton text={siteUrl(`/articles/${a.slug}`)} label="Copy link" /> : <span className="text-xs text-stone-700">Not public yet</span>}</td>
          </tr>
        ))}
      </Table>
      <Pagination page={page} pages={Math.max(1, Math.ceil(total / 25))} href={qs} />
    </div>
  );
}
