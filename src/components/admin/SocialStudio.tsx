"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { saveGraphicAction, saveGraphicPresetAction, deleteGraphicPresetAction } from "@/app/admin/social/actions";
import { ImageField } from "./MediaPicker";
import { Alert } from "@/components/ui";
import { CopyButton } from "@/components/ui/client";

type Size = "landscape" | "square" | "portrait" | "story";
type Template = "brandCover" | "cover" | "dayStats" | "quote" | "milestone" | "article";
type Logo = "badge" | "primary" | "circle" | "none";
type Backdrop = "art" | "thumbnail" | "theme";
export interface Spec { template: Template; size: Size; theme: "dark" | "green" | "bone"; kicker: string; title: string; subtitle: string; quote: string; reference: string; stats: { label: string; value: string }[]; imageId: string | null; showArt: boolean; logo: Logo; backdrop: Backdrop; issueLabel: string; dateLabel: string; pillars: boolean }
export interface Preset { id: string; name: string; spec: Partial<Spec> }

// Per-issue text is never carried over from a template.
const PER_ISSUE: (keyof Spec)[] = ["title", "subtitle", "issueLabel", "dateLabel", "stats", "quote"];

export function SocialStudio({ initial, sizes, templates, themes, logos, backdrops, presets, captions, issueId }: { initial: Spec; sizes: Record<Size, { w: number; h: number; label: string }>; templates: Record<Template, string>; themes: Record<string, string>; logos: Record<Logo, string>; backdrops: Record<Backdrop, string>; presets: Preset[]; captions: { label: string; text: string }[]; issueId: string | null }) {
  const [s, setS] = useState<Spec>(initial);
  const [presetName, setPresetName] = useState("");
  const [presetMsg, setPresetMsg] = useState<{ ok?: string; error?: string }>({});
  const applyPreset = (id: string) => {
    const p = presets.find((x) => x.id === id);
    if (!p) return;
    const keep = Object.fromEntries(PER_ISSUE.map((k) => [k, s[k]]));
    setS((x) => ({ ...x, ...p.spec, ...keep }) as Spec);
    setSaved({});
  };
  const [src, setSrc] = useState("");
  const [alt, setAlt] = useState("");
  const [saved, setSaved] = useState<{ id?: string; message?: string; error?: string }>({});
  const [pending, start] = useTransition();
  const json = useMemo(() => JSON.stringify(s), [s]);
  useEffect(() => { const t = setTimeout(() => setSrc(`/api/admin/graphics?spec=${encodeURIComponent(json)}`), 500); return () => clearTimeout(t); }, [json]);
  const set = (p: Partial<Spec>) => { setS((x) => ({ ...x, ...p })); setSaved({}); };
  const showStats = s.template === "dayStats";
  const showQuote = s.template === "quote";
  const isBrandCover = s.template === "brandCover";
  const dims = sizes[s.size];
  return (
    <div className="grid gap-6 xl:grid-cols-[24rem_minmax(0,1fr)]">
      <form className="panel space-y-3 p-4" onSubmit={(e) => e.preventDefault()} aria-label="Graphic settings">
        {presets.length > 0 && (
          <div className="field"><label className="label" htmlFor="g-p">Start from a saved template</label>
            <select id="g-p" className="input" defaultValue="" onChange={(e) => { applyPreset(e.target.value); e.target.value = ""; }}>
              <option value="">Choose…</option>
              {presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <p className="hint">Applies the look (template, size, colors, logo, background). Your headline and issue details are kept.</p>
          </div>
        )}
        <div className="field"><label className="label" htmlFor="g-t">Template</label><select id="g-t" className="input" value={s.template} onChange={(e) => set({ template: e.target.value as Template })}>{Object.entries(templates).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="field"><label className="label" htmlFor="g-s">Size</label><select id="g-s" className="input" value={s.size} onChange={(e) => set({ size: e.target.value as Size })}>{Object.entries(sizes).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
        <div className="field"><label className="label" htmlFor="g-th">Color theme</label><select id="g-th" className="input" value={s.theme} onChange={(e) => set({ theme: e.target.value as Spec["theme"] })}>{Object.entries(themes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="field"><label className="label" htmlFor="g-l">Logo</label><select id="g-l" className="input" value={s.logo} onChange={(e) => set({ logo: e.target.value as Logo })}>{Object.entries(logos).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          {s.logo === "primary" && <p className="hint">The primary logo has dark tagline text, so on dark backgrounds the shield logo is used instead.</p>}
        </div>
        {isBrandCover && (
          <>
            <div className="field"><label className="label" htmlFor="g-b">Background</label><select id="g-b" className="input" value={s.backdrop} onChange={(e) => set({ backdrop: e.target.value as Backdrop })}>{Object.entries(backdrops).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <p className="hint">A featured photo (below) replaces the background.</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="field"><label className="label" htmlFor="g-i">Issue</label><input id="g-i" className="input" maxLength={40} placeholder="Issue #001" value={s.issueLabel} onChange={(e) => set({ issueLabel: e.target.value })} /></div>
              <div className="field"><label className="label" htmlFor="g-d">Date</label><input id="g-d" className="input" maxLength={40} value={s.dateLabel} onChange={(e) => set({ dateLabel: e.target.value })} /></div>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={s.pillars} onChange={(e) => set({ pillars: e.target.checked })} /> “Faith • Family • Health” bar</label>
            {s.backdrop === "thumbnail" && !s.imageId && <p className="hint">The publication thumbnail is used exactly as supplied; only the issue and date are added. Headline and subtitle aren’t shown on this background.</p>}
          </>
        )}
        <div className="field"><label className="label" htmlFor="g-k">Small label</label><input id="g-k" className="input" maxLength={60} value={s.kicker} onChange={(e) => set({ kicker: e.target.value })} /></div>
        {!showQuote && <div className="field"><label className="label" htmlFor="g-ti">Headline</label><input id="g-ti" className="input" maxLength={140} value={s.title} onChange={(e) => set({ title: e.target.value })} /></div>}
        {!showQuote && <div className="field"><label className="label" htmlFor="g-su">Subtitle</label><input id="g-su" className="input" maxLength={200} value={s.subtitle} onChange={(e) => set({ subtitle: e.target.value })} /></div>}
        {isBrandCover && <div className="field"><label className="label" htmlFor="g-sr">Scripture reference (optional)</label><input id="g-sr" className="input" maxLength={80} placeholder="1 Corinthians 10:31" value={s.reference} onChange={(e) => set({ reference: e.target.value })} /></div>}
        {showQuote && <>
          <div className="field"><label className="label" htmlFor="g-q">Quote or verse (KJV for scripture)</label><textarea id="g-q" className="input" rows={4} maxLength={400} value={s.quote} onChange={(e) => set({ quote: e.target.value })} /></div>
          <div className="field"><label className="label" htmlFor="g-r">Reference</label><input id="g-r" className="input" maxLength={80} value={s.reference} onChange={(e) => set({ reference: e.target.value })} /></div>
        </>}
        {showStats && (
          <fieldset className="space-y-2"><legend className="label">Numbers (up to 4)</legend>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="grid grid-cols-2 gap-2">
                <input aria-label={`Stat ${i + 1} value`} className="input" placeholder="Value" maxLength={16} value={s.stats[i]?.value ?? ""} onChange={(e) => { const st = [...s.stats]; st[i] = { label: st[i]?.label ?? "", value: e.target.value }; set({ stats: st.filter((x) => x && (x.label || x.value)) }); }} />
                <input aria-label={`Stat ${i + 1} label`} className="input" placeholder="Label" maxLength={24} value={s.stats[i]?.label ?? ""} onChange={(e) => { const st = [...s.stats]; st[i] = { value: st[i]?.value ?? "", label: e.target.value }; set({ stats: st.filter((x) => x && (x.label || x.value)) }); }} />
              </div>
            ))}
            <p className="hint">Prefilled from published data only. Double-check before posting.</p>
          </fieldset>
        )}
        <ImageField label={isBrandCover ? "Featured photo (public library only)" : "Background photo (public library only)"} value={s.imageId} onChange={(imageId) => set({ imageId })} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={s.showArt} onChange={(e) => set({ showArt: e.target.checked })} /> Mountain artwork (when no photo)</label>
      </form>
      <div className="min-w-0 space-y-4">
        <div className="flex justify-center rounded border border-stone-200 bg-stone-100 p-3">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="Graphic preview" width={dims.w} height={dims.h} className="h-auto max-h-[70vh] w-auto max-w-full shadow" />
          ) : <p className="p-10 text-sm">Rendering…</p>}
        </div>
        <div className="panel space-y-3 p-4">
          <div className="field"><label className="label" htmlFor="g-alt">Alt text</label><input id="g-alt" className="input" value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="Describe the graphic for screen readers" /></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" disabled={pending} onClick={() => start(async () => { const r = await saveGraphicAction(s, { issueId, alt }); setSaved(r.ok ? { id: r.id, message: r.message } : { error: r.error }); })}>{pending ? "Saving…" : issueId ? "Save & use as issue cover" : "Save to media library"}</button>
            {saved.id && <a className="btn btn-outline" href={`/media/${saved.id}`} download={`operation-unchunk-${s.template}-${s.size}.png`}>Download PNG</a>}
            {issueId && <Link className="btn btn-ghost" href={`/admin/newsletters/${issueId}`}>Back to issue</Link>}
          </div>
          {saved.message && <Alert tone="success">{saved.message}</Alert>}
          {saved.error && <Alert tone="error">{saved.error}</Alert>}
        </div>
        <section className="panel space-y-3 p-4" aria-label="Saved templates">
          <h2 className="font-heading font-extrabold">Save this look as a template</h2>
          <div className="flex flex-wrap gap-2">
            <label className="sr-only" htmlFor="g-pn">Template name</label>
            <input id="g-pn" className="input max-w-xs" maxLength={80} placeholder="e.g. Daily Unchunk — dark" value={presetName} onChange={(e) => setPresetName(e.target.value)} />
            <button type="button" className="btn btn-outline" disabled={pending} onClick={() => start(async () => { const r = await saveGraphicPresetAction(s, presetName); setPresetMsg(r.ok ? { ok: "Template saved." } : { error: r.error }); if (r.ok) setPresetName(""); })}>Save template</button>
          </div>
          {presetMsg.ok && <Alert tone="success">{presetMsg.ok}</Alert>}
          {presetMsg.error && <Alert tone="error">{presetMsg.error}</Alert>}
          {presets.length > 0 && (
            <ul className="divide-y divide-stone-200 text-sm">
              {presets.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span>{p.name}</span>
                  <span className="flex gap-1">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => applyPreset(p.id)}>Apply</button>
                    <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={() => { if (confirm(`Delete the template “${p.name}”?`)) start(async () => { await deleteGraphicPresetAction(p.id); }); }}>Delete</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        {captions.length > 0 && (
          <section className="panel space-y-3 p-4" aria-label="Captions">
            <h2 className="font-heading font-extrabold">Captions</h2>
            {captions.map((c) => (
              <div key={c.label} className="space-y-1"><div className="flex items-center gap-2"><strong className="text-sm">{c.label}</strong><CopyButton text={c.text} /></div><pre className="whitespace-pre-wrap rounded bg-stone-100 p-2 text-sm">{c.text}</pre></div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
