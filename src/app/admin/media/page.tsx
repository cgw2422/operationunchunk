import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { mediaUsage } from "@/lib/media";
import { AdminHeader, Card, Flash } from "@/components/admin/ui";
import { SubmitButton, ConfirmButton } from "@/components/ui/client";
import { updateMediaAction, deleteMediaAction } from "../actions";
import { MediaUploader } from "@/components/admin/MediaUploader";
import Link from "next/link";
import { MEDIA_FOLDERS } from "@/shared/media-url";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Media library" };

export default async function MediaAdmin({ searchParams }: { searchParams: Promise<{ msg?: string; selected?: string; q?: string; filter?: string; page?: string; folder?: string }> }) {
  await requirePermissionPage("media.manage");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  // The library lists PUBLIC assets only. Private tracking photos never appear here.
  const folder = MEDIA_FOLDERS.find(([f]) => f === sp.folder)?.[0];
  const where: Prisma.MediaAssetWhereInput = { visibility: "PUBLIC", ...(folder ? { folder } : {}), ...(sp.filter === "noalt" ? { OR: [{ alt: null }, { alt: "" }] } : {}), ...(sp.q ? { OR: [{ alt: { contains: sp.q, mode: "insensitive" } }, { caption: { contains: sp.q, mode: "insensitive" } }, { folder: { contains: sp.q, mode: "insensitive" } }, { tags: { has: sp.q.toLowerCase() } }] } : {}) };
  const [items, total] = await Promise.all([db.mediaAsset.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 48, take: 48 }), db.mediaAsset.count({ where })]);
  const sel = sp.selected ? await db.mediaAsset.findFirst({ where: { id: sp.selected, visibility: "PUBLIC" } }) : null;
  const usage = sel ? await mediaUsage(sel.id) : null;
  return (
    <div>
      <AdminHeader title="Media library" description="Public images for articles, pages, videos and newsletters. Uploads are re-encoded and stripped of GPS/camera metadata. Private progress photos are never listed here." />
      <Flash msg={sp.msg} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div>
          <form className="mb-4 flex flex-wrap gap-2"><label htmlFor="mq" className="sr-only">Search</label><input id="mq" name="q" defaultValue={sp.q} className="input max-w-xs" placeholder="Search alt, caption, folder, tag" /><button className="btn btn-dark">Search</button><Link href="/admin/media?filter=noalt" className="btn btn-ghost">Missing alt text</Link></form>
          <nav aria-label="Folders" className="mb-4 flex flex-wrap gap-1.5 text-sm">
            <Link href="/admin/media" aria-current={!folder ? "page" : undefined} className="rounded-full border border-stone-300 px-3 py-1 font-semibold aria-[current=page]:bg-charcoal aria-[current=page]:text-bone">All</Link>
            {MEDIA_FOLDERS.map(([f, label]) => <Link key={f} href={`/admin/media?folder=${f}`} aria-current={folder === f ? "page" : undefined} className="rounded-full border border-stone-300 px-3 py-1 font-semibold aria-[current=page]:bg-charcoal aria-[current=page]:text-bone">{label}</Link>)}
          </nav>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-6">
            {items.map((m) => (
              <li key={m.id}><Link href={`/admin/media?selected=${m.id}`} className={`block border-2 ${sel?.id === m.id ? "border-signal" : "border-transparent"} hover:border-charcoal`} aria-label={`Edit image: ${m.alt || "missing alt text"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/media/${m.id}?w=320`} alt="" loading="lazy" className="aspect-square w-full object-cover" />{!m.alt && <span className="block bg-signal px-1 text-[0.65rem] font-bold">NO ALT</span>}
              </Link></li>
            ))}
          </ul>
          {!items.length && <p className="text-sm text-stone-700">No images.</p>}
          <p className="mt-3 text-xs text-stone-700">{total} image(s){total > 48 && <> · {page > 1 && <Link className="underline" href={`/admin/media?page=${page - 1}`}>Prev</Link>} {page * 48 < total && <Link className="underline" href={`/admin/media?page=${page + 1}`}>Next</Link>}</>}</p>
        </div>
        <div className="space-y-4">
          <Card title="Upload"><MediaUploader /></Card>
          {sel && usage && (
            <Card title="Image details">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/media/${sel.id}`} alt="" className="mb-3 w-full border border-stone-300" />
              <p className="mb-2 text-xs text-stone-700">{sel.width}×{sel.height} · {(sel.sizeBytes / 1024).toFixed(0)} KB · {sel.kind} · URL: /media/{sel.id}</p>
              <form action={updateMediaAction} className="space-y-2"><input type="hidden" name="id" value={sel.id} />
                <div className="field"><label className="label" htmlFor="m-alt">Alt text</label><input id="m-alt" name="alt" defaultValue={sel.alt ?? ""} className="input" /></div>
                <div className="field"><label className="label" htmlFor="m-cap">Caption</label><input id="m-cap" name="caption" defaultValue={sel.caption ?? ""} className="input" /></div>
                <div className="field"><label className="label" htmlFor="m-f">Folder</label><input id="m-f" name="folder" defaultValue={sel.folder ?? ""} className="input" /></div>
                <div className="field"><label className="label" htmlFor="m-t">Tags</label><input id="m-t" name="tags" defaultValue={sel.tags.join(", ")} className="input" /></div>
                <SubmitButton className="btn btn-primary btn-sm">Save</SubmitButton>
              </form>
              <div className="mt-4 border-t border-stone-200 pt-3 text-sm">
                <p className="font-semibold">Where it&apos;s used</p>
                {usage.total === 0 ? <p className="text-stone-700">Not used anywhere.</p> : <ul className="list-disc pl-5 text-stone-700">{usage.publishedArticles > 0 && <li>Featured/social image on {usage.publishedArticles} published article(s)</li>}{usage.referencedIn.map((a) => <li key={a.id}><Link className="underline" href={`/admin/articles/${a.id}`}>{a.title}</Link> ({a.status.toLowerCase()})</li>)}{usage.videos > 0 && <li>{usage.videos} video thumbnail(s)</li>}{usage.issues > 0 && <li>{usage.issues} newsletter cover(s)</li>}{usage.publishedDays > 0 && <li>{usage.publishedDays} published day(s)</li>}</ul>}
                <form action={deleteMediaAction} className="mt-3"><input type="hidden" name="id" value={sel.id} />{usage.total > 0 && <input type="hidden" name="force" value="1" />}<ConfirmButton className="btn btn-ghost btn-sm text-danger" message={usage.total > 0 ? "This image is in use and will disappear from those places. Delete anyway?" : "Delete this image?"}>Delete image</ConfirmButton></form>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
