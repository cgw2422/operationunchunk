"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ARTICLE_BLOCK_LABELS, ARTICLE_BLOCK_TYPES, PROGRESS_STAT_FIELDS, defaultArticleBlock, type ArticleBlock, type ArticleBlockType } from "@/shared/blocks";
import { saveArticleAction, articleStatusAction } from "@/app/admin/articles/actions";
import { RichText } from "./RichText";
import { ImageField, MediaPicker } from "./MediaPicker";
import { Alert, Badge, cx } from "@/components/ui";
import { CopyButton } from "@/components/ui/client";
import { STATUS_TONE } from "./ui";

export interface EditorArticle {
  id: string; title: string; subtitle: string | null; slug: string; type: string; excerpt: string | null; body: ArticleBlock[];
  featuredImageId: string | null; ogImageId: string | null; featured: boolean; showOnHomepage: boolean; seoTitle: string | null; metaDescription: string | null;
  canonicalUrl: string | null; dayNumber: number | null; scriptureRef: string | null; scriptureText: string | null; recipe: RecipeState | null;
  categoryIds: string[]; tags: string[]; related: { id: string; title: string }[]; videos: { id: string; title: string }[];
  status: string; publishedAt: string | null; scheduledAt: string | null;
}
interface RecipeState { servings?: number | null; prepMinutes?: number | null; cookMinutes?: number | null; ingredients: string[]; instructions: string[]; nutrition?: { calories?: number | null; proteinG?: number | null; carbsG?: number | null; fatG?: number | null } | null; notes?: string | null }

export function ArticleEditor({ initial, categories, siteOrigin, canPublish, reusable }: { initial: EditorArticle; categories: { id: string; name: string }[]; siteOrigin: string; canPublish: boolean; reusable: { id: string; name: string }[] }) {
  const [a, setA] = useState<EditorArticle>(initial);
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<{ at?: string; error?: string; saving?: boolean }>({});
  const [statusMsg, setStatusMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  const [when, setWhen] = useState("");
  const seq = useRef(0);

  const update = useCallback((patch: Partial<EditorArticle>) => { setA((x) => ({ ...x, ...patch })); setDirty(true); }, []);
  const setBlocks = useCallback((fn: (b: ArticleBlock[]) => ArticleBlock[]) => { setA((x) => ({ ...x, body: fn(x.body) })); setDirty(true); }, []);

  const payload = useMemo(() => ({
    title: a.title, subtitle: a.subtitle, slug: a.slug, type: a.type, excerpt: a.excerpt, body: a.body, featuredImageId: a.featuredImageId, ogImageId: a.ogImageId,
    featured: a.featured, showOnHomepage: a.showOnHomepage, seoTitle: a.seoTitle, metaDescription: a.metaDescription, canonicalUrl: a.canonicalUrl || null,
    dayNumber: a.dayNumber, scriptureRef: a.scriptureRef, scriptureText: a.scriptureText,
    recipe: a.type === "RECIPE" ? { ...(a.recipe ?? { ingredients: [], instructions: [] }), ingredients: (a.recipe?.ingredients ?? []).filter(Boolean), instructions: (a.recipe?.instructions ?? []).filter(Boolean) } : null,
    categoryIds: a.categoryIds, tags: a.tags, relatedIds: a.related.map((r) => r.id), videoIds: a.videos.map((v) => v.id),
  }), [a]);

  const save = useCallback(async (revision = false) => {
    const my = ++seq.current;
    setSaveState((s) => ({ ...s, saving: true }));
    const r = await saveArticleAction(a.id, payload, { revision });
    if (my !== seq.current && !revision) return;
    if (r.ok) { setDirty(false); setSaveState({ at: r.savedAt }); if (r.slug && r.slug !== a.slug) setA((x) => ({ ...x, slug: r.slug! })); }
    else setSaveState({ error: r.error });
    return r.ok;
  }, [a.id, a.slug, payload]);

  // Autosave 2.5s after the last change.
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => { void save(false); }, 2500);
    return () => clearTimeout(t);
  }, [dirty, payload, save]);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); } };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const doStatus = (action: "publish" | "schedule" | "unpublish" | "archive" | "draft") => start(async () => {
    setStatusMsg({});
    if (dirty && !(await save(true))) return setStatusMsg({ error: "Fix the save error first." });
    const r = await articleStatusAction(a.id, action, action === "schedule" ? new Date(when).toISOString() : undefined);
    if (r.ok) { setA((x) => ({ ...x, status: r.status ?? x.status })); setStatusMsg({ ok: action === "publish" ? "Published." : action === "schedule" ? "Scheduled." : "Status updated." }); }
    else setStatusMsg({ error: r.error });
  });

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    setBlocks((b) => arrayMove(b, b.findIndex((x) => x.id === e.active.id), b.findIndex((x) => x.id === e.over!.id)));
  };
  const url = `${siteOrigin}/articles/${a.slug}`;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-4">
        <div className="sticky top-14 z-20 -mx-4 flex flex-wrap items-center gap-2 border-b border-stone-200 bg-bone/95 px-4 py-2 text-sm backdrop-blur sm:-mx-8 sm:px-8">
          <Badge tone={STATUS_TONE[a.status]}>{a.status.toLowerCase()}</Badge>
          <span aria-live="polite" className="text-stone-700">{saveState.saving ? "Saving…" : saveState.error ? <span className="text-danger">⚠ {saveState.error}</span> : dirty ? "Unsaved changes" : saveState.at ? `Saved ${new Date(saveState.at).toLocaleTimeString()}` : "All changes saved"}</span>
          <span className="flex-1" />
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void save(true)}>Save version</button>
          <Link className="btn btn-ghost btn-sm" href={`/admin/articles/${a.id}/preview`} target="_blank">Preview</Link>
        </div>
        <div className="field"><label className="label" htmlFor="ed-title">Title</label><input id="ed-title" value={a.title} onChange={(e) => update({ title: e.target.value })} className="input font-heading text-2xl font-extrabold" /></div>
        <div className="field"><label className="label" htmlFor="ed-sub">Subtitle</label><input id="ed-sub" value={a.subtitle ?? ""} onChange={(e) => update({ subtitle: e.target.value })} className="input" /></div>

        {a.type === "DEVOTIONAL" && (
          <div className="panel grid gap-3 p-4 sm:grid-cols-[1fr_2fr]">
            <div className="field"><label className="label" htmlFor="ed-sr">Scripture reference (KJV)</label><input id="ed-sr" value={a.scriptureRef ?? ""} onChange={(e) => update({ scriptureRef: e.target.value })} className="input" /></div>
            <div className="field"><label className="label" htmlFor="ed-st">Scripture text (KJV)</label><textarea id="ed-st" value={a.scriptureText ?? ""} onChange={(e) => update({ scriptureText: e.target.value })} rows={2} className="input" /></div>
          </div>
        )}
        {a.type === "RECIPE" && <RecipeFields r={a.recipe ?? { ingredients: [], instructions: [] }} onChange={(recipe) => update({ recipe })} />}

        <h2 className="pt-2 font-heading text-lg font-extrabold">Content blocks</h2>
        <DndContext id="article-blocks" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={a.body.map((b) => b.id)} strategy={verticalListSortingStrategy}>
            <ol className="space-y-3">
              {a.body.map((b, i) => (
                <SortableBlock key={b.id} b={b} index={i} count={a.body.length} reusable={reusable}
                  onChange={(nb) => setBlocks((all) => all.map((x) => (x.id === b.id ? nb : x)))}
                  onMove={(d) => setBlocks((all) => arrayMove(all, i, i + d))}
                  onRemove={() => setBlocks((all) => all.filter((x) => x.id !== b.id))}
                  onDuplicate={() => setBlocks((all) => [...all.slice(0, i + 1), { ...structuredClone(b), id: defaultArticleBlock(b.type).id }, ...all.slice(i + 1)])} />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
        <AddBlock onAdd={(t) => setBlocks((b) => [...b, defaultArticleBlock(t)])} />
      </div>

      <aside className="space-y-4" aria-label="Article settings">
        <section className="panel space-y-3 p-4">
          <h2 className="font-heading font-extrabold">Publishing</h2>
          {statusMsg.ok && <Alert tone="success">{statusMsg.ok}</Alert>}
          {statusMsg.error && <Alert tone="error">{statusMsg.error}</Alert>}
          {a.status === "SCHEDULED" && a.scheduledAt && <p className="text-sm">Scheduled for {new Date(a.scheduledAt).toLocaleString()}</p>}
          {canPublish ? (
            <div className="space-y-2">
              {a.status !== "PUBLISHED" && <button type="button" disabled={pending} className="btn btn-primary w-full" onClick={() => doStatus("publish")}>{a.publishedAt ? "Republish" : "Publish now"}</button>}
              {a.status !== "PUBLISHED" && (
                <div className="flex gap-2"><label htmlFor="ed-when" className="sr-only">Schedule date and time</label><input id="ed-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="input" /><button type="button" disabled={pending || !when} className="btn btn-outline" onClick={() => doStatus("schedule")}>Schedule</button></div>
              )}
              {(a.status === "PUBLISHED" || a.status === "SCHEDULED") && <button type="button" disabled={pending} className="btn btn-outline w-full" onClick={() => { if (confirm("Unpublish? The URL will stop working until you republish.")) doStatus("unpublish"); }}>{a.status === "SCHEDULED" ? "Cancel schedule" : "Unpublish"}</button>}
              {a.status !== "ARCHIVED" && <button type="button" disabled={pending} className="btn btn-ghost btn-sm w-full" onClick={() => doStatus("archive")}>Archive</button>}
              {a.status === "ARCHIVED" && <button type="button" disabled={pending} className="btn btn-ghost btn-sm w-full" onClick={() => doStatus("draft")}>Restore to draft</button>}
            </div>
          ) : <p className="text-sm text-stone-700">Your role can edit but not publish.</p>}
        </section>
        <section className="panel space-y-3 p-4">
          <h2 className="font-heading font-extrabold">Permanent URL</h2>
          <div className="field"><label className="label" htmlFor="ed-slug">Slug</label><input id="ed-slug" value={a.slug} onChange={(e) => update({ slug: e.target.value })} className="input font-mono text-sm" />
            {a.publishedAt && <p className="hint">Changing this creates a redirect from the old URL.</p>}</div>
          <p className="break-all text-xs">{url}</p>
          {a.status === "PUBLISHED" ? <CopyButton text={url} label="Copy link" /> : <p className="hint">Copy Link becomes available once published.</p>}
        </section>
        <section className="panel space-y-3 p-4">
          <h2 className="font-heading font-extrabold">Details</h2>
          <div className="field"><label className="label" htmlFor="ed-type">Type</label><select id="ed-type" value={a.type} onChange={(e) => update({ type: e.target.value })} className="input">{[["ARTICLE", "Article"], ["MISSION_LOG", "Mission log"], ["DEVOTIONAL", "Devotional"], ["RECIPE", "Recipe"], ["WEEKLY_DEBRIEF", "Weekly debrief"], ["MONTHLY_RECAP", "Monthly recap"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          {a.type === "MISSION_LOG" && <div className="field"><label className="label" htmlFor="ed-day">Day number</label><input id="ed-day" type="number" min={1} value={a.dayNumber ?? ""} onChange={(e) => update({ dayNumber: e.target.value ? Number(e.target.value) : null })} className="input" /></div>}
          <div className="field"><label className="label" htmlFor="ed-ex">Excerpt</label><textarea id="ed-ex" rows={3} maxLength={500} value={a.excerpt ?? ""} onChange={(e) => update({ excerpt: e.target.value })} className="input" /><p className="hint">Shown on cards and in the newsletter picker. Left blank, it&apos;s taken from the first paragraph.</p></div>
          <ImageField label="Featured image" value={a.featuredImageId} onChange={(featuredImageId) => update({ featuredImageId })} />
          <fieldset><legend className="label">Categories</legend><div className="mt-1 grid gap-1">{categories.map((c) => <label key={c.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={a.categoryIds.includes(c.id)} onChange={(e) => update({ categoryIds: e.target.checked ? [...a.categoryIds, c.id] : a.categoryIds.filter((x) => x !== c.id) })} /> {c.name}</label>)}</div></fieldset>
          <div className="field"><label className="label" htmlFor="ed-tags">Tags</label><input id="ed-tags" defaultValue={a.tags.join(", ")} onBlur={(e) => update({ tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })} className="input" /><p className="hint">Comma-separated.</p></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={a.showOnHomepage} onChange={(e) => update({ showOnHomepage: e.target.checked })} /> Show on homepage</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={a.featured} onChange={(e) => update({ featured: e.target.checked })} /> Featured</label>
        </section>
        <section className="panel space-y-3 p-4">
          <h2 className="font-heading font-extrabold">Related & videos</h2>
          <Picker label="Related articles" kind="articles" value={a.related} exclude={a.id} onChange={(related) => update({ related })} max={6} />
          <Picker label="Videos" kind="videos" value={a.videos} onChange={(videos) => update({ videos })} max={10} />
        </section>
        <section className="panel space-y-3 p-4">
          <h2 className="font-heading font-extrabold">SEO & sharing</h2>
          <div className="field"><label className="label" htmlFor="ed-seo">SEO title</label><input id="ed-seo" value={a.seoTitle ?? ""} maxLength={200} onChange={(e) => update({ seoTitle: e.target.value })} className="input" placeholder={a.title} /></div>
          <div className="field"><label className="label" htmlFor="ed-md">Meta description</label><textarea id="ed-md" rows={3} maxLength={320} value={a.metaDescription ?? ""} onChange={(e) => update({ metaDescription: e.target.value })} className="input" /><p className="hint">{(a.metaDescription ?? "").length}/160 recommended</p></div>
          <div className="field"><label className="label" htmlFor="ed-can">Canonical URL (optional)</label><input id="ed-can" type="url" value={a.canonicalUrl ?? ""} onChange={(e) => update({ canonicalUrl: e.target.value })} className="input" /></div>
          <ImageField label="Social share image (1200×630)" value={a.ogImageId} onChange={(ogImageId) => update({ ogImageId })} />
          <div className="border border-stone-200 bg-white p-2 text-xs" aria-label="Search result preview"><p className="truncate text-[#1a0dab]">{a.seoTitle || a.title} | Operation Unchunk</p><p className="truncate text-mission">{url}</p><p className="line-clamp-2 text-stone-700">{a.metaDescription || a.excerpt}</p></div>
        </section>
      </aside>
    </div>
  );
}

function AddBlock({ onAdd }: { onAdd: (t: ArticleBlockType) => void }) {
  const [t, setT] = useState<ArticleBlockType>("text");
  return (
    <div className="flex flex-wrap items-end gap-2 border-2 border-dashed border-stone-300 p-3">
      <div className="field"><label className="label" htmlFor="add-block">Add a block</label><select id="add-block" value={t} onChange={(e) => setT(e.target.value as ArticleBlockType)} className="input">{ARTICLE_BLOCK_TYPES.map((x) => <option key={x} value={x}>{ARTICLE_BLOCK_LABELS[x]}</option>)}</select></div>
      <button type="button" className="btn btn-dark" onClick={() => onAdd(t)}>+ Add</button>
      <div className="flex flex-wrap gap-1">{(["text", "heading", "image", "scripture", "video"] as ArticleBlockType[]).map((x) => <button key={x} type="button" className="btn btn-ghost btn-sm" onClick={() => onAdd(x)}>+ {ARTICLE_BLOCK_LABELS[x]}</button>)}</div>
    </div>
  );
}

function SortableBlock({ b, index, count, onChange, onMove, onRemove, onDuplicate, reusable }: { b: ArticleBlock; index: number; count: number; onChange: (b: ArticleBlock) => void; onMove: (d: number) => void; onRemove: () => void; onDuplicate: () => void; reusable: { id: string; name: string }[] }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: b.id });
  const p = b.props as Record<string, unknown>;
  const set = (patch: Record<string, unknown>) => onChange({ ...b, props: { ...p, ...patch } });
  const s = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : "");
  const [pick, setPick] = useState(false);
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cx("panel bg-white", isDragging && "z-10 shadow-xl")}>
      <div className="flex items-center gap-1 border-b border-stone-200 px-2 py-1">
        <button type="button" className="cursor-grab px-1 text-stone-700" aria-label={`Drag to reorder ${ARTICLE_BLOCK_LABELS[b.type]} block`} {...attributes} {...listeners}>⠿</button>
        <span className="eyebrow !text-[0.66rem] text-stone-700">{ARTICLE_BLOCK_LABELS[b.type]}{b.role ? ` · ${b.role}` : ""}</span>
        <span className="flex-1" />
        <button type="button" className="btn btn-ghost btn-sm" disabled={index === 0} onClick={() => onMove(-1)} aria-label="Move up">↑</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={index === count - 1} onClick={() => onMove(1)} aria-label="Move down">↓</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDuplicate} aria-label="Duplicate block">⧉</button>
        <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={() => { if (confirm("Remove this block?")) onRemove(); }} aria-label="Remove block">✕</button>
      </div>
      <div className="space-y-2 p-3">
        {b.type === "heading" && <div className="flex gap-2"><label className="sr-only" htmlFor={`${b.id}-l`}>Level</label><select id={`${b.id}-l`} value={Number(p.level) || 2} onChange={(e) => set({ level: Number(e.target.value) })} className="input w-24"><option value={2}>H2</option><option value={3}>H3</option></select><label className="sr-only" htmlFor={`${b.id}-t`}>Heading text</label><input id={`${b.id}-t`} value={s("text")} onChange={(e) => set({ text: e.target.value })} className="input font-heading font-extrabold" placeholder="Heading" /></div>}
        {b.type === "text" && <RichText label="Paragraph text" value={s("html")} onChange={(html) => set({ html })} />}
        {(b.type === "image") && (
          <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
            <button type="button" onClick={() => setPick(true)} className="grid aspect-square place-items-center border border-dashed border-stone-300 text-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {s("mediaId") ? <img src={`/media/${s("mediaId")}`} alt="" className="h-full w-full object-cover" /> : "Choose image"}
            </button>
            <div className="space-y-2"><div className="field"><label className="label" htmlFor={`${b.id}-a`}>Alt text</label><input id={`${b.id}-a`} value={s("alt")} onChange={(e) => set({ alt: e.target.value })} className="input" /></div><div className="field"><label className="label" htmlFor={`${b.id}-c`}>Caption</label><input id={`${b.id}-c`} value={s("caption")} onChange={(e) => set({ caption: e.target.value })} className="input" /></div></div>
            <MediaPicker open={pick} onClose={() => setPick(false)} onPick={(m) => { set({ mediaId: m.id, alt: s("alt") || m.alt || "" }); setPick(false); }} />
          </div>
        )}
        {b.type === "gallery" && (
          <div>
            {p.fromDay ? <p className="text-sm">Shows the approved photos from {String(p.fromDay)}.</p> : (
              <>
                <ul className="flex flex-wrap gap-2">{((p.images as { mediaId: string; alt?: string }[]) ?? []).map((im, i) => (
                  <li key={im.mediaId + i} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/media/${im.mediaId}`} alt={im.alt ?? ""} className="h-20 w-20 object-cover" />
                    <button type="button" aria-label="Remove image" className="absolute right-0 top-0 bg-charcoal px-1 text-xs text-bone" onClick={() => set({ images: (p.images as unknown[]).filter((_, j) => j !== i) })}>✕</button>
                  </li>))}</ul>
                <button type="button" className="btn btn-outline btn-sm mt-2" onClick={() => setPick(true)}>+ Add image</button>
                <MediaPicker open={pick} onClose={() => setPick(false)} onPick={(m) => { set({ images: [...((p.images as unknown[]) ?? []), { mediaId: m.id, alt: m.alt ?? "" }] }); setPick(false); }} />
              </>
            )}
          </div>
        )}
        {b.type === "video" && <div className="grid gap-2 sm:grid-cols-2"><div className="field"><label className="label" htmlFor={`${b.id}-u`}>Video URL (TikTok, YouTube, Instagram, Facebook)</label><input id={`${b.id}-u`} type="url" value={s("url")} onChange={(e) => set({ url: e.target.value })} className="input" /></div><div className="field"><label className="label" htmlFor={`${b.id}-vt`}>Title</label><input id={`${b.id}-vt`} value={s("title")} onChange={(e) => set({ title: e.target.value })} className="input" /></div></div>}
        {b.type === "quote" && <div className="grid gap-2"><label className="sr-only" htmlFor={`${b.id}-q`}>Quote</label><textarea id={`${b.id}-q`} rows={2} value={s("text")} onChange={(e) => set({ text: e.target.value })} className="input" placeholder="Quote" /><label className="sr-only" htmlFor={`${b.id}-ci`}>Attribution</label><input id={`${b.id}-ci`} value={s("cite")} onChange={(e) => set({ cite: e.target.value })} className="input" placeholder="Attribution" /></div>}
        {b.type === "scripture" && <div className="grid gap-2 sm:grid-cols-[1fr_2fr]"><div className="field"><label className="label" htmlFor={`${b.id}-r`}>Reference (KJV)</label><input id={`${b.id}-r`} value={s("reference")} onChange={(e) => set({ reference: e.target.value })} className="input" /></div><div className="field"><label className="label" htmlFor={`${b.id}-x`}>Text (KJV)</label><textarea id={`${b.id}-x`} rows={2} value={s("text")} onChange={(e) => set({ text: e.target.value })} className="input" /></div></div>}
        {b.type === "button" && <div className="grid gap-2 sm:grid-cols-2"><div className="field"><label className="label" htmlFor={`${b.id}-bl`}>Label</label><input id={`${b.id}-bl`} value={s("label")} onChange={(e) => set({ label: e.target.value })} className="input" /></div><div className="field"><label className="label" htmlFor={`${b.id}-bh`}>Link (https://… or /path)</label><input id={`${b.id}-bh`} value={s("href")} onChange={(e) => set({ href: e.target.value })} className="input" /></div></div>}
        {b.type === "divider" && <p className="text-sm text-stone-700">A horizontal divider.</p>}
        {b.type === "callout" && <div className="space-y-2"><div className="flex gap-2"><label className="sr-only" htmlFor={`${b.id}-ct`}>Tone</label><select id={`${b.id}-ct`} value={s("tone") || "info"} onChange={(e) => set({ tone: e.target.value })} className="input w-32"><option value="info">Info</option><option value="warning">Highlight</option></select><label className="sr-only" htmlFor={`${b.id}-ch`}>Callout title</label><input id={`${b.id}-ch`} value={s("title")} onChange={(e) => set({ title: e.target.value })} className="input" placeholder="Title" /></div><RichText minimal label="Callout text" value={s("html")} onChange={(html) => set({ html })} /></div>}
        {b.type === "table" && <TableEditor rows={(p.rows as string[][]) ?? [["", ""]]} header={!!p.header} onChange={(rows, header) => set({ rows, header })} />}
        {b.type === "progressStats" && (
          <div className="space-y-2">
            <div className="field"><label className="label" htmlFor={`${b.id}-d`}>Day (leave empty for the latest published day)</label><input id={`${b.id}-d`} type="date" value={s("date")} onChange={(e) => set({ date: e.target.value || null })} className="input w-48" /></div>
            <fieldset><legend className="label">Stats to show</legend><div className="grid grid-cols-2 gap-1 sm:grid-cols-3">{Object.entries(PROGRESS_STAT_FIELDS).map(([k, l]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={((p.fields as string[]) ?? []).includes(k)} onChange={(e) => set({ fields: e.target.checked ? [...((p.fields as string[]) ?? []), k] : ((p.fields as string[]) ?? []).filter((x) => x !== k) })} /> {l}</label>)}</div></fieldset>
            <p className="hint">Only approved, published numbers are ever shown.</p>
          </div>
        )}
        {b.type === "chart" && <div className="field"><label className="label" htmlFor={`${b.id}-rg`}>Range</label><select id={`${b.id}-rg`} value={s("range") || "90"} onChange={(e) => set({ range: e.target.value })} className="input w-48"><option value="30">30 days</option><option value="90">90 days</option><option value="year">This year</option><option value="all">All time</option></select><p className="hint">Weight chart from approved data only.</p></div>}
        {b.type === "foodDiary" && <div className="field"><label className="label" htmlFor={`${b.id}-fd`}>Day</label><input id={`${b.id}-fd`} type="date" value={s("date")} onChange={(e) => set({ date: e.target.value || null })} className="input w-48" /><p className="hint">Shows the meals approved for that day.</p></div>}
        {b.type === "reusable" && <div className="field"><label className="label" htmlFor={`${b.id}-rb`}>Reusable block</label><select id={`${b.id}-rb`} value={s("reusableId")} onChange={(e) => set({ reusableId: e.target.value || null })} className="input"><option value="">Choose…</option>{reusable.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>}
      </div>
    </li>
  );
}

function TableEditor({ rows, header, onChange }: { rows: string[][]; header: boolean; onChange: (r: string[][], h: boolean) => void }) {
  const cols = Math.max(1, ...rows.map((r) => r.length));
  const setCell = (i: number, j: number, v: string) => onChange(rows.map((r, a) => (a === i ? Array.from({ length: cols }, (_, b) => (b === j ? v : r[b] ?? "")) : r)), header);
  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={header} onChange={(e) => onChange(rows, e.target.checked)} /> First row is a header</label>
      <div className="overflow-x-auto"><table><tbody>{rows.map((r, i) => <tr key={i}>{Array.from({ length: cols }, (_, j) => <td key={j}><input aria-label={`Row ${i + 1} column ${j + 1}`} value={r[j] ?? ""} onChange={(e) => setCell(i, j, e.target.value)} className="input py-1 text-sm" /></td>)}</tr>)}</tbody></table></div>
      <div className="flex gap-2"><button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange([...rows, Array(cols).fill("")], header)}>+ Row</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(rows.map((r) => [...r, ""]), header)}>+ Column</button>{rows.length > 1 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(rows.slice(0, -1), header)}>− Row</button>}{cols > 1 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(rows.map((r) => r.slice(0, cols - 1)), header)}>− Column</button>}</div>
    </div>
  );
}

function RecipeFields({ r, onChange }: { r: RecipeState; onChange: (r: RecipeState) => void }) {
  const n = r.nutrition ?? {};
  const num = (v: string) => (v === "" ? null : Number(v));
  return (
    <section className="panel space-y-3 p-4" aria-labelledby="rec-h">
      <h2 id="rec-h" className="font-heading font-extrabold">Recipe</h2>
      <div className="grid grid-cols-3 gap-2">
        {([["servings", "Servings"], ["prepMinutes", "Prep (min)"], ["cookMinutes", "Cook (min)"]] as const).map(([k, l]) => <div key={k} className="field"><label className="label" htmlFor={`rec-${k}`}>{l}</label><input id={`rec-${k}`} type="number" min={0} value={r[k] ?? ""} onChange={(e) => onChange({ ...r, [k]: num(e.target.value) })} className="input" /></div>)}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([["calories", "Calories / serving"], ["proteinG", "Protein g"], ["carbsG", "Carbs g"], ["fatG", "Fat g"]] as const).map(([k, l]) => <div key={k} className="field"><label className="label" htmlFor={`rec-n-${k}`}>{l}</label><input id={`rec-n-${k}`} type="number" min={0} step="0.1" value={n[k] ?? ""} onChange={(e) => onChange({ ...r, nutrition: { ...n, [k]: num(e.target.value) } })} className="input" /></div>)}
      </div>
      <div className="field"><label className="label" htmlFor="rec-ing">Ingredients (one per line)</label><textarea id="rec-ing" rows={6} value={r.ingredients.join("\n")} onChange={(e) => onChange({ ...r, ingredients: e.target.value.split("\n") })} className="input" /></div>
      <div className="field"><label className="label" htmlFor="rec-ins">Instructions (one step per line)</label><textarea id="rec-ins" rows={6} value={r.instructions.join("\n")} onChange={(e) => onChange({ ...r, instructions: e.target.value.split("\n") })} className="input" /></div>
      <div className="field"><label className="label" htmlFor="rec-notes">Notes</label><textarea id="rec-notes" rows={2} value={r.notes ?? ""} onChange={(e) => onChange({ ...r, notes: e.target.value })} className="input" /></div>
    </section>
  );
}

function Picker({ label, kind, value, onChange, exclude, max }: { label: string; kind: "articles" | "videos"; value: { id: string; title: string }[]; onChange: (v: { id: string; title: string }[]) => void; exclude?: string; max: number }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ id: string; title: string; status?: string }[]>([]);
  useEffect(() => {
    if (!q.trim()) { setRes([]); return; }
    const t = setTimeout(async () => {
      const r = await fetch(`/api/admin/search?kind=${kind}&q=${encodeURIComponent(q)}`);
      if (r.ok) setRes((await r.json()).items);
    }, 250);
    return () => clearTimeout(t);
  }, [q, kind]);
  return (
    <div className="field">
      <span className="label">{label}</span>
      <ul className="space-y-1">{value.map((v) => <li key={v.id} className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{v.title}</span><button type="button" className="btn btn-ghost btn-sm" aria-label={`Remove ${v.title}`} onClick={() => onChange(value.filter((x) => x.id !== v.id))}>✕</button></li>)}</ul>
      {value.length < max && (
        <div className="relative">
          <input aria-label={`Search ${label.toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search to add…" className="input" />
          {res.length > 0 && <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto border-2 border-charcoal bg-white">{res.filter((r) => r.id !== exclude && !value.some((v) => v.id === r.id)).map((r) => <li key={r.id}><button type="button" className="block w-full px-2 py-1.5 text-left text-sm hover:bg-bone-200" onClick={() => { onChange([...value, { id: r.id, title: r.title }]); setQ(""); setRes([]); }}>{r.title}{r.status && r.status !== "PUBLISHED" ? <span className="text-stone-700"> ({r.status.toLowerCase()})</span> : null}</button></li>)}</ul>}
        </div>
      )}
    </div>
  );
}
