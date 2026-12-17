import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { signedPrivateUrl } from "@/lib/media";
import { PhotoUpload } from "@/components/app/PhotoUpload";
import { formatShortDate, fromDbDate } from "@/shared/dates";
import { formatWeight } from "@/shared/units";
import { Badge, EmptyState } from "@/components/ui";
import { ConfirmButton } from "@/components/ui/client";
import { deletePhotoAction, setPhotoPublicAction } from "../actions";

export const metadata = { title: "Progress photos" };

export default async function PhotosPage({ searchParams }: { searchParams: Promise<{ a?: string; b?: string; pose?: string }> }) {
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const sp = await searchParams;
  const photos = await db.progressPhoto.findMany({ where: { userId: u.id, ...(sp.pose ? { pose: sp.pose as "FRONT" } : {}) }, orderBy: [{ localDate: "desc" }, { createdAt: "desc" }] });
  const publicCopies = await db.mediaAsset.findMany({ where: { ownerId: u.id, visibility: "PUBLIC", sourceId: { in: photos.map((p) => p.mediaId) } }, select: { sourceId: true } });
  const isPublic = new Set(publicCopies.map((c) => c.sourceId));
  const a = photos.find((p) => p.id === sp.a) ?? photos.at(-1);
  const b = photos.find((p) => p.id === sp.b) ?? photos[0];
  return (
    <div className="space-y-5">
      <div><h1 className="font-display text-5xl">Progress photos</h1><p className="text-sm text-stone-700">🔒 Private. A photo only appears publicly if you mark it public — and you can revoke that any time.</p></div>
      <section id="add" className="panel scroll-mt-20 p-4"><h2 className="font-heading text-lg font-extrabold">Add photos</h2><div className="mt-3"><PhotoUpload today={ctx.today} unit={ctx.prefs.weightUnit === "LB" ? "lb" : "kg"} /></div></section>
      {photos.length >= 2 && a && b && (
        <section className="panel p-4" aria-labelledby="cmp">
          <h2 id="cmp" className="font-heading text-lg font-extrabold">Before &amp; after</h2>
          <p className="text-sm text-stone-700">Starts with your first and latest photo. Pick any two to compare side by side.</p>
          <form className="mt-2 flex flex-wrap items-end gap-2">
            {(["a", "b"] as const).map((k) => (
              <div key={k} className="field"><label className="label" htmlFor={`cmp-${k}`}>{k === "a" ? "Before" : "After"}</label><select id={`cmp-${k}`} name={k} defaultValue={(k === "a" ? a : b).id} className="input">{photos.map((p) => <option key={p.id} value={p.id}>{formatShortDate(fromDbDate(p.localDate))} · {p.pose.toLowerCase()}{p.label ? ` · ${p.label}` : ""}</option>)}</select></div>
            ))}
            <button className="btn btn-outline">Compare</button>
          </form>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {[a, b].map((p, i) => (
              <figure key={i} className="border-2 border-charcoal">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={signedPrivateUrl(p.mediaId)} alt={`${i ? "After" : "Before"}: ${p.pose.toLowerCase()} photo from ${formatShortDate(fromDbDate(p.localDate))}`} className="aspect-[3/4] w-full object-cover" />
                <figcaption className="bg-charcoal px-2 py-1 text-xs font-bold text-bone">{formatShortDate(fromDbDate(p.localDate))}{p.weightGrams ? ` · ${formatWeight(p.weightGrams, ctx.prefs.weightUnit)}` : ""}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}
      <nav aria-label="Filter by pose" className="flex flex-wrap gap-1">{["", "FRONT", "SIDE", "BACK", "CUSTOM"].map((p) => <Link key={p} href={p ? `?pose=${p}` : "?"} aria-current={(sp.pose ?? "") === p ? "true" : undefined} className="btn btn-sm btn-outline aria-[current=true]:bg-charcoal aria-[current=true]:text-bone">{p ? p.toLowerCase() : "All"}</Link>)}</nav>
      {photos.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((p) => (
            <li key={p.id} className="panel overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={signedPrivateUrl(p.mediaId)} alt={`${p.pose.toLowerCase()} progress photo, ${formatShortDate(fromDbDate(p.localDate))}`} className="aspect-[3/4] w-full object-cover" loading="lazy" />
              <div className="p-2 text-xs">
                <p className="font-bold">{formatShortDate(fromDbDate(p.localDate))} · {p.pose.toLowerCase()} {isPublic.has(p.mediaId) ? <Badge tone="orange">Public</Badge> : <Badge>Private</Badge>}</p>
                {p.weightGrams && <p>{formatWeight(p.weightGrams, ctx.prefs.weightUnit)}</p>}
                {p.label && <p className="font-semibold">{p.label}</p>}
                {p.notes && <p className="text-stone-700">{p.notes}</p>}
                <div className="mt-1 flex flex-wrap gap-1">
                  <form action={setPhotoPublicAction}><input type="hidden" name="mediaId" value={p.mediaId} /><input type="hidden" name="public" value={isPublic.has(p.mediaId) ? "0" : "1"} /><ConfirmButton className="btn btn-sm btn-outline !min-h-8 !px-2" message={isPublic.has(p.mediaId) ? "Revoke public access? The public copy will be deleted and disappear from anywhere it was shown." : "Make a public copy of this photo? It can then be used in published logs and newsletters. You can revoke it later."}>{isPublic.has(p.mediaId) ? "Revoke public" : "Make public"}</ConfirmButton></form>
                  <form action={deletePhotoAction}><input type="hidden" name="id" value={p.id} /><ConfirmButton className="btn btn-sm btn-ghost !min-h-8 !px-2 text-danger" message="Delete this photo permanently?">Delete</ConfirmButton></form>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No photos yet">Front, side and back on Day 1 make the best before-and-afters later. They stay private.</EmptyState>}
    </div>
  );
}
