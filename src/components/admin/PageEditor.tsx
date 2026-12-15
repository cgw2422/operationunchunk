"use client";
import { useState, useTransition } from "react";
import { RichText } from "./RichText";
import { FocalImageField, PORTRAIT_CROPS, CARD_CROPS } from "./FocalImageField";
import { savePageAction } from "@/app/admin/actions";
import { Alert } from "@/components/ui";
import type { PhotoSlot, GallerySlot } from "@/lib/settings";

interface Section {
  id: string;
  heading: string;
  body: string;
  scriptureRef?: string;
  scriptureText?: string;
  commentary?: string;
  imageId?: string | null;
  imageAlt?: string;
  imageFocus?: string;
  imageLayout?: "wide" | "left" | "right";
  photoSlot?: PhotoSlot;
  gallerySlot?: GallerySlot;
  kind?: "text" | "timeline" | "newsletter" | "gallery";
  hidden?: boolean;
  prompt?: string;
}
export interface PageData { key: string; title: string; subtitle: string; seoTitle: string; metaDescription: string; sections: Section[]; needsLegalReview: boolean }

const SLOT_NAME: Record<PhotoSlot, string> = {
  founder: "Founder portrait",
  family: "My Why family photo",
  journey: "My Journey photo",
  marriage: "Marriage and Family photo",
  growingFamily: "Growing Family photo",
  humor: "Behind-the-scenes (humor) photo",
};
const GALLERY_NAME: Record<GallerySlot, string> = { family: "Family gallery", adventures: "Dad & Eli Adventures gallery" };

export function PageEditor({ page }: { page: PageData }) {
  const [p, setP] = useState(page);
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const setSec = (i: number, patch: Partial<Section>) => setP((x) => ({ ...x, sections: x.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const move = (i: number, d: number) => setP((x) => { const s = [...x.sections]; const [m] = s.splice(i, 1); s.splice(i + d, 0, m); return { ...x, sections: s }; });
  const isStory = ["my-journey", "my-why"].includes(p.key);
  return (
    <div className="space-y-4">
      <div className="panel grid gap-3 p-4 sm:grid-cols-2">
        <div className="field"><label className="label" htmlFor="pg-t">Title</label><input id="pg-t" value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} className="input" /></div>
        <div className="field"><label className="label" htmlFor="pg-s">Subtitle</label><input id="pg-s" value={p.subtitle} onChange={(e) => setP({ ...p, subtitle: e.target.value })} className="input" /></div>
        <div className="field"><label className="label" htmlFor="pg-seo">SEO title</label><input id="pg-seo" value={p.seoTitle} onChange={(e) => setP({ ...p, seoTitle: e.target.value })} className="input" /></div>
        <div className="field"><label className="label" htmlFor="pg-md">Meta description</label><input id="pg-md" value={p.metaDescription} maxLength={320} onChange={(e) => setP({ ...p, metaDescription: e.target.value })} className="input" /></div>
        {["privacy", "terms", "health-disclaimer"].includes(p.key) && <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={p.needsLegalReview} onChange={(e) => setP({ ...p, needsLegalReview: e.target.checked })} className="mt-1" /> Still needs professional legal review (uncheck only after a qualified professional has reviewed this page).</label>}
      </div>
      <p className="hint">
        Sections with no text, scripture or photo (and galleries with no photos) are hidden on the public page — leave a section empty until you&apos;re ready to write it in your own words.
        {isStory && " The header photo for this page is set in Settings → Photos."}
      </p>
      {p.sections.map((s, i) => {
        const live = s.kind === "timeline" || s.kind === "newsletter" || s.kind === "gallery";
        return (
          <section key={s.id} className={`panel space-y-3 p-4 ${s.hidden ? "opacity-70" : ""}`} aria-label={`Section ${i + 1}: ${s.heading || "untitled"}`}>
            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor={`h-${s.id}`}>Heading</label>
              <input id={`h-${s.id}`} value={s.heading} onChange={(e) => setSec(i, { heading: e.target.value })} className="input font-heading font-extrabold" placeholder="Section heading" />
              <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move section up">↑</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={i === p.sections.length - 1} onClick={() => move(i, 1)} aria-label="Move section down">↓</button>
              <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={() => { if (confirm("Remove this section?")) setP({ ...p, sections: p.sections.filter((_, j) => j !== i) }); }} aria-label="Remove section">✕</button>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!s.hidden} onChange={(e) => setSec(i, { hidden: e.target.checked })} /> Hide this section on the site</label>
            {s.prompt && <p className="rounded border-l-4 border-signal bg-bone-200 px-3 py-2 text-sm"><strong>Ideas for this section</strong> (only you see this): {s.prompt}</p>}
            {s.kind === "gallery" && (
              <div className="rounded bg-bone-200 px-3 py-2 text-sm">
                <strong>Photo gallery.</strong> Shows the{" "}
                <select aria-label="Which gallery" value={s.gallerySlot ?? "family"} onChange={(e) => setSec(i, { gallerySlot: e.target.value as GallerySlot })} className="input inline-block w-auto py-1 text-sm">
                  {(Object.keys(GALLERY_NAME) as GallerySlot[]).map((g) => <option key={g} value={g}>{GALLERY_NAME[g]}</option>)}
                </select>{" "}
                from <a href="/admin/settings" className="underline">Settings → Photos</a>, where you add, remove, caption and reorder its photos. Optional intro text below.
              </div>
            )}
            {s.kind === "timeline" && <p className="rounded bg-bone-200 px-3 py-2 text-sm"><strong>Live progress timeline.</strong> Fills in automatically from your published mission logs and milestones. Optional intro text below.</p>}
            {s.kind === "newsletter" && <p className="rounded bg-bone-200 px-3 py-2 text-sm"><strong>Newsletter signup.</strong> The heading is the signup headline; the text below (optional) replaces the default line under it.</p>}
            <RichText label={live ? "Intro text (optional)" : `${s.heading || "Section"} text`} value={s.body} onChange={(body) => setSec(i, { body })} />
            {!live && (
              <>
                <details open={!!s.scriptureText}>
                  <summary className="cursor-pointer text-sm font-semibold">Scripture and your commentary</summary>
                  <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_2fr]">
                    <div className="field"><label className="label" htmlFor={`sr-${s.id}`}>Scripture reference (KJV)</label><input id={`sr-${s.id}`} value={s.scriptureRef ?? ""} onChange={(e) => setSec(i, { scriptureRef: e.target.value })} className="input" /></div>
                    <div className="field"><label className="label" htmlFor={`st-${s.id}`}>Scripture text (KJV)</label><textarea id={`st-${s.id}`} rows={2} value={s.scriptureText ?? ""} onChange={(e) => setSec(i, { scriptureText: e.target.value })} className="input" /></div>
                  </div>
                  {s.scriptureText && (
                    <div className="mt-3">
                      <p className="label">Your commentary <span className="font-normal text-stone-600">— what this verse means to you, shown beneath it</span></p>
                      <RichText label="Your commentary on this verse" value={s.commentary ?? ""} onChange={(commentary) => setSec(i, { commentary })} />
                    </div>
                  )}
                </details>
                <details open={!!s.imageId || !!s.photoSlot}>
                  <summary className="cursor-pointer text-sm font-semibold">Photo</summary>
                  <div className="mt-2 space-y-2">
                    <div className="field"><label className="label" htmlFor={`ps-${s.id}`}>Photo from Settings → Photos</label>
                      <select id={`ps-${s.id}`} value={s.photoSlot ?? ""} onChange={(e) => setSec(i, { photoSlot: (e.target.value || undefined) as PhotoSlot | undefined })} className="input">
                        <option value="">None</option>
                        {(Object.keys(SLOT_NAME) as PhotoSlot[]).map((k) => <option key={k} value={k}>{SLOT_NAME[k]}</option>)}
                      </select>
                      <span className="hint">Shown when you haven&apos;t chosen a photo for this section below. Change the photo itself in Settings → Photos.</span>
                    </div>
                    <FocalImageField label="Section photo" value={s.imageId ?? null} onChange={(imageId) => setSec(i, { imageId })} focus={s.imageFocus} onFocus={(imageFocus) => setSec(i, { imageFocus })} crops={s.imageLayout && s.imageLayout !== "wide" ? PORTRAIT_CROPS : CARD_CROPS} />
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="field"><label className="label" htmlFor={`ia-${s.id}`}>Photo description (alt text)</label><input id={`ia-${s.id}`} value={s.imageAlt ?? ""} onChange={(e) => setSec(i, { imageAlt: e.target.value })} className="input" /></div>
                      <div className="field"><label className="label" htmlFor={`il-${s.id}`}>Photo placement</label>
                        <select id={`il-${s.id}`} value={s.imageLayout ?? "wide"} onChange={(e) => setSec(i, { imageLayout: e.target.value as Section["imageLayout"] })} className="input">
                          <option value="wide">Full width, below the text</option><option value="right">Beside the text, on the right</option><option value="left">Beside the text, on the left</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </details>
              </>
            )}
          </section>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-outline" onClick={() => setP({ ...p, sections: [...p.sections, { id: `s${Date.now().toString(36)}`, heading: "New section", body: "" }] })}>+ Add section</button>
        {isStory && !p.sections.some((s) => s.kind === "newsletter") && <button type="button" className="btn btn-ghost" onClick={() => setP({ ...p, sections: [...p.sections, { id: "newsletter", heading: "Follow along from day one", body: "", kind: "newsletter" }] })}>+ Newsletter signup</button>}
        {isStory && <button type="button" className="btn btn-ghost" onClick={() => setP({ ...p, sections: [...p.sections, { id: `g${Date.now().toString(36)}`, heading: "Photos", body: "", kind: "gallery", gallerySlot: "family" }] })}>+ Photo gallery</button>}
        {isStory && !p.sections.some((s) => s.kind === "timeline") && <button type="button" className="btn btn-ghost" onClick={() => setP({ ...p, sections: [...p.sections, { id: "timeline", heading: "The journey so far", body: "", kind: "timeline" }] })}>+ Progress timeline</button>}
      </div>
      <div className="sticky bottom-0 flex items-center gap-3 border-t-2 border-charcoal bg-bone py-3">
        <button type="button" disabled={pending} className="btn btn-primary" onClick={() => start(async () => { const r = await savePageAction(p.key, p); setMsg(r.ok ? { ok: true, text: "Saved and live." } : { text: r.error ?? "Save failed" }); })}>{pending ? "Saving…" : "Save page"}</button>
        <a href={`/${p.key}`} target="_blank" className="btn btn-ghost btn-sm">View page</a>
        {msg && <span role={msg.ok ? "status" : "alert"}><Alert tone={msg.ok ? "success" : "error"}>{msg.text}</Alert></span>}
      </div>
    </div>
  );
}
