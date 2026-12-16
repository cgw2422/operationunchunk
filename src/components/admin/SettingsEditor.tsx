"use client";
import { useState, useTransition } from "react";
import { saveSettingsAction } from "@/app/admin/actions";
import { ImageField } from "./MediaPicker";
import { FocalImageField, HERO_CROPS, CARD_CROPS, PORTRAIT_CROPS, type Crop } from "./FocalImageField";
import { Alert, cx } from "@/components/ui";
import type { SiteSettings, MenuItem, GalleryPhoto } from "@/lib/settings";

type F =
  | { k: string; label: string; type?: "text" | "textarea" | "bool" | "url" | "image"; hint?: string; rows?: number }
  | { k: string; label: string; type: "focalImage"; focusKey: string; crops?: Crop[]; hint?: string }
  | { k: string; label: string; type: "heading" }
  | { k: string; label: string; type: "gallery"; hint?: string };

const GROUPS: { key: keyof SiteSettings; label: string; intro?: string; fields: F[] }[] = [
  { key: "homepage", label: "Homepage", intro: "Every piece of text on the homepage. Blank lines in the introduction start a new paragraph.", fields: [
    { k: "_h1", label: "Hero", type: "heading" },
    { k: "eyebrow", label: "Small line above the headline" }, { k: "headline1", label: "Headline line 1" }, { k: "headline2", label: "Headline line 2 (underlined)" },
    { k: "secondary", label: "Line under the headline" },
    { k: "intro", label: "Introduction", type: "textarea", rows: 9, hint: "The last paragraph is shown in bold italics." },
    { k: "joinCta", label: "Main button (jumps to the newsletter signup)" }, { k: "exploreCta", label: "Second button (goes to My Journey)" },
    { k: "ctaSupport", label: "Small line under the buttons" },
    { k: "heroImageId", label: "Hero photo — desktop", type: "focalImage", focusKey: "heroImageFocus", crops: HERO_CROPS, hint: "Landscape. On desktop it fills the right side of the hero (people on the right, text on the left); on phones it sits above the headline, uncropped. The landscape artwork is shown until you add one." },
    { k: "heroImageMobileId", label: "Hero photo — phone (optional)", type: "focalImage", focusKey: "heroImageMobileFocus", crops: [{ label: "Phone", aspect: "4 / 3" }], hint: "Only if phones need a different photo or crop. If empty, the desktop photo is shown above the headline on phones." },
    { k: "heroImageAlt", label: "Hero photo description (alt text: who and what is in the photo)" },
    { k: "_h2", label: "Mission at a Glance", type: "heading" },
    { k: "glanceEmpty", label: "Message before your first progress update", type: "textarea" },
    { k: "_h3", label: "Pillars", type: "heading" },
    { k: "pillars.0.title", label: "Pillar 1 title" }, { k: "pillars.0.text", label: "Pillar 1 text" }, { k: "pillars.1.title", label: "Pillar 2 title" }, { k: "pillars.1.text", label: "Pillar 2 text" }, { k: "pillars.2.title", label: "Pillar 3 title" }, { k: "pillars.2.text", label: "Pillar 3 text" },
    { k: "_h4", label: "The Why Behind the Weight", type: "heading" },
    { k: "whyTitle", label: "Title" }, { k: "whyText", label: "Text", type: "textarea" },
    { k: "whyImageId", label: "Photo (optional)", type: "focalImage", focusKey: "whyImageFocus", crops: PORTRAIT_CROPS, hint: "Shown as a framed print beside the text (portrait or landscape both work). The cross-on-the-mountain artwork is shown until you add one." },
    { k: "whyImageAlt", label: "Photo description (alt text)" },
    { k: "_h5", label: "Latest sections", type: "heading" },
    { k: "logTitle", label: "Mission log title" }, { k: "logEmpty", label: "Mission log message before the first log", type: "textarea" },
    { k: "videosTitle", label: "Videos title" }, { k: "videosEmpty", label: "Videos message before the first video", type: "textarea" },
    { k: "articlesTitle", label: "Articles title" }, { k: "articlesEmpty", label: "Articles message before the first article", type: "textarea" },
    { k: "_h6", label: "Newsletter signup", type: "heading" },
    { k: "signupTitle", label: "Signup title" }, { k: "signupText", label: "Signup text", type: "textarea" },
    { k: "_h7", label: "Show or hide sections", type: "heading" },
    { k: "sections.mission", label: "Mission at a Glance", type: "bool" }, { k: "sections.pillars", label: "Pillars", type: "bool" }, { k: "sections.why", label: "The Why", type: "bool" },
    { k: "sections.latestLog", label: "Latest mission log", type: "bool" }, { k: "sections.videos", label: "Videos", type: "bool" }, { k: "sections.articles", label: "Latest articles", type: "bool" }, { k: "sections.newsletter", label: "Newsletter signup", type: "bool" },
  ] },
  { key: "photos", label: "Photos", intro: "Your own photos, by where they appear. Empty slots simply don't show on the site (or the branded landscape artwork is used) — never stock or generated photos of people. The homepage hero and Why photos are in the Homepage tab.", fields: [
    { k: "_p1", label: "You", type: "heading" },
    { k: "founderImageId", label: "Founder portrait (you, on your own)", type: "focalImage", focusKey: "founderImageFocus", crops: PORTRAIT_CROPS, hint: "Used on the newsletter page's personal note and any section set to the founder portrait. Portrait works best." },
    { k: "founderImageAlt", label: "Founder portrait description (alt text)" },
    { k: "_p2", label: "My Journey", type: "heading" },
    { k: "journeyImageId", label: "My Journey photo", type: "focalImage", focusKey: "journeyImageFocus", crops: PORTRAIT_CROPS, hint: "Shown beside the introduction on My Journey. Portrait photos keep their shape." },
    { k: "journeyImageAlt", label: "My Journey photo description (alt text)" },
    { k: "familyGallery", label: "Family gallery — “The People Behind My Why”", type: "gallery", hint: "A small album on My Journey. Visitors can click a photo to enlarge it." },
    { k: "adventuresGallery", label: "Dad & Eli Adventures gallery", type: "gallery", hint: "Father-son photos on My Journey. Add more as you go." },
    { k: "humorImageId", label: "Behind-the-scenes / humor photo", type: "focalImage", focusKey: "humorImageFocus", crops: CARD_CROPS, hint: "“We Don't Take Ourselves Too Seriously” on My Journey." },
    { k: "humorImageAlt", label: "Humor photo description (alt text)" },
    { k: "_p3", label: "My Why", type: "heading" },
    { k: "familyImageId", label: "My Why family photo", type: "focalImage", focusKey: "familyImageFocus", crops: PORTRAIT_CROPS, hint: "The main family photo at the top of My Why." },
    { k: "familyImageAlt", label: "Family photo description (alt text)" },
    { k: "marriageImageId", label: "Marriage and Family photo", type: "focalImage", focusKey: "marriageImageFocus", crops: PORTRAIT_CROPS, hint: "Shown in the Marriage and Family section of My Why." },
    { k: "marriageImageAlt", label: "Marriage and Family photo description (alt text)" },
    { k: "growingFamilyImageId", label: "Growing Family photo", type: "focalImage", focusKey: "growingFamilyImageFocus", crops: PORTRAIT_CROPS, hint: "Shown in the optional “Our Growing Family” section. Swap it any time, or hide the section in Pages → My Why." },
    { k: "growingFamilyImageAlt", label: "Growing Family photo description (alt text)" },
    { k: "_p4", label: "Newsletter and Daily Logs", type: "heading" },
    { k: "newsletterLifestyleImageId", label: "Newsletter page lifestyle photo", type: "focalImage", focusKey: "newsletterLifestyleImageFocus", crops: CARD_CROPS, hint: "Supporting photo beside “Real life, every day” on The Daily Unchunk page (text is in the Newsletter tab)." },
    { k: "newsletterLifestyleImageAlt", label: "Lifestyle photo description (alt text)" },
    { k: "dailyLogsImageId", label: "Daily Mission Logs page photo (optional)", type: "focalImage", focusKey: "dailyLogsImageFocus", crops: CARD_CROPS, hint: "A supporting photo at the top of the Daily Mission Logs page. It is never added to individual logs — each log keeps its own photos." },
    { k: "dailyLogsImageAlt", label: "Daily Logs photo description (alt text)" },
    { k: "newsletterArtworkId", label: "Newsletter artwork (optional)", type: "image", hint: "The official Daily Unchunk artwork is used when empty. 1200×630 works best." },
    { k: "newsletterArtworkAlt", label: "Newsletter artwork description (alt text)" },
    { k: "_p5", label: "Articles", type: "heading" },
    { k: "defaultArticleImageId", label: "Default article image", type: "focalImage", focusKey: "defaultArticleImageFocus", crops: CARD_CROPS, hint: "Used on article cards when an article has no featured image. Each article can still have its own." },
  ] },
  { key: "brand", label: "Branding", fields: [{ k: "logoMediaId", label: "Logo override (optional — the approved Operation Unchunk logo is used by default)", type: "image" }, { k: "logoAlt", label: "Logo alt text" }, { k: "slogan", label: "Slogan" }, { k: "statement", label: "Brand statement" }] },
  { key: "scripture", label: "Foundational scripture", fields: [{ k: "reference", label: "Reference" }, { k: "text", label: "Text (KJV)", type: "textarea" }] },
  { key: "mission", label: "Mission", fields: [{ k: "statement", label: "Mission statement", type: "textarea" }] },
  { key: "newsletter", label: "Newsletter", intro: "Signup forms across the site and The Daily Unchunk page.", fields: [
    { k: "title", label: "Newsletter name" }, { k: "tagline", label: "Tagline" }, { k: "copy", label: "Short description", type: "textarea" },
    { k: "buttonLabel", label: "Button label" }, { k: "consentText", label: "Consent checkbox text", type: "textarea" },
    { k: "introTitle", label: "Personal note title" }, { k: "personalIntro", label: "Personal note (blank lines start a new paragraph)", type: "textarea", rows: 7 },
    { k: "benefits", label: "What subscribers get (one per line)", type: "textarea", rows: 5 }, { k: "freeNote", label: "Free subscription note" },
    { k: "description", label: "Longer description (used in previews)", type: "textarea" },
  ] },
  { key: "social", label: "Social links", fields: [{ k: "tiktok", label: "TikTok", type: "url" }, { k: "youtube", label: "YouTube", type: "url" }, { k: "instagram", label: "Instagram", type: "url" }, { k: "facebook", label: "Facebook", type: "url" }] },
  { key: "videos", label: "Videos (TikTok)", intro: "Your TikTok profile is shown with TikTok's official Creator Profile Embed, which displays your recent videos automatically. No API keys or individual video links are needed. Individual videos added under Videos are still used in articles and newsletters.", fields: [
    { k: "tiktokProfileUrl", label: "TikTok profile URL", type: "url", hint: "For example https://www.tiktok.com/@operationunchunk" },
    { k: "homepageEmbed", label: "Show the TikTok profile embed on the homepage (Latest Videos)", type: "bool" },
    { k: "videosPageEmbed", label: "Show the TikTok profile embed on the Videos page", type: "bool" },
    { k: "followLabel", label: "Follow button label" },
    { k: "introTitle", label: "Videos page introduction title" },
    { k: "intro", label: "Videos page introduction (blank lines start a new paragraph)", type: "textarea", rows: 5 },
  ] },
  { key: "contact", label: "Contact", fields: [{ k: "email", label: "Public contact email (optional)" }, { k: "note", label: "Contact note", type: "textarea" }] },
  { key: "footer", label: "Footer", fields: [{ k: "tagline", label: "Footer tagline" }] },
  { key: "seo", label: "SEO", fields: [{ k: "defaultTitle", label: "Default page title" }, { k: "titleSuffix", label: "Title suffix" }, { k: "defaultDescription", label: "Default description", type: "textarea" }, { k: "ogImageId", label: "Default social share image (1200×630). The Daily Unchunk artwork is used when empty.", type: "image" }] },
  { key: "progress", label: "Public progress", fields: [{ k: "showWeights", label: "Show weights publicly (if off, only non-weight stats appear)", type: "bool" }, { k: "showGoal", label: "Show goal weight", type: "bool" }, { k: "showPhotos", label: "Show progress photos you've chosen to share", type: "bool" }] },
];

function get(o: unknown, path: string): unknown { return path.split(".").reduce<unknown>((a, k) => (a == null ? a : (a as Record<string, unknown>)[k]), o); }
function set<T>(o: T, path: string, v: unknown): T {
  const [h, ...rest] = path.split(".");
  const copy: Record<string, unknown> | unknown[] = Array.isArray(o) ? [...o] : { ...(o as Record<string, unknown>) };
  (copy as Record<string, unknown>)[h] = rest.length ? set((o as Record<string, unknown>)[h], rest.join("."), v) : v;
  return copy as T;
}

export function SettingsEditor({ settings, routes, pageHeaderRoutes }: { settings: SiteSettings; routes: string[]; pageHeaderRoutes: [string, string][] }) {
  const [tab, setTab] = useState<string>("homepage");
  const [s, setS] = useState(settings);
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const group = GROUPS.find((g) => g.key === tab);
  const save = (key: keyof SiteSettings) => start(async () => { setMsg(null); const r = await saveSettingsAction(key, s[key]); setMsg(r.ok ? { ok: true, text: "Saved. Changes are live." } : { text: r.error ?? "Save failed" }); });
  const tabs: [string, string][] = [...GROUPS.map((g) => [g.key, g.label] as [string, string]), ["menu", "Menu"]];
  return (
    <div className="grid gap-6 lg:grid-cols-[12rem_minmax(0,1fr)]">
      <nav aria-label="Settings groups"><ul className="flex flex-wrap gap-1 lg:flex-col">{tabs.map(([k, l]) => <li key={k}><button type="button" aria-current={tab === k ? "page" : undefined} onClick={() => { setTab(k); setMsg(null); }} className={cx("w-full px-3 py-1.5 text-left text-sm font-semibold", tab === k ? "bg-charcoal text-bone" : "hover:bg-bone-200")}>{l}</button></li>)}</ul></nav>
      <div className="panel space-y-3 p-5">
        {msg && <Alert tone={msg.ok ? "success" : "error"}>{msg.text}</Alert>}
        {group && (
          <>
            <h2 className="font-heading text-xl font-extrabold">{group.label}</h2>
            {group.intro && <p className="hint">{group.intro}</p>}
            {group.fields.map((f) => {
              const v = get(s[group.key], f.k);
              const id = `set-${group.key}-${f.k}`;
              const upd = (k: string) => (nv: unknown) => setS((x) => ({ ...x, [group.key]: set(x[group.key], k, nv) }));
              if (f.type === "heading") return <h3 key={f.k} className="border-b-2 border-charcoal pb-1 pt-4 font-heading text-lg font-extrabold">{f.label}</h3>;
              if (f.type === "bool") return <label key={f.k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!v} onChange={(e) => upd(f.k)(e.target.checked)} /> {f.label}</label>;
              if (f.type === "gallery") return <GalleryEditor key={f.k} label={f.label} hint={f.hint} items={(v as GalleryPhoto[]) ?? []} onChange={upd(f.k)} />;
              if (f.type === "focalImage") return <FocalImageField key={f.k} label={f.label} hint={f.hint} value={(v as string) ?? null} onChange={upd(f.k)} focus={get(s[group.key], f.focusKey) as string} onFocus={upd(f.focusKey)} crops={f.crops} />;
              if (f.type === "image") return <div key={f.k}><ImageField label={f.label} value={(v as string) ?? null} onChange={upd(f.k)} />{f.hint && <p className="hint">{f.hint}</p>}</div>;
              return (
                <div key={f.k} className="field">
                  <label className="label" htmlFor={id}>{f.label}</label>
                  {f.type === "textarea" ? <textarea id={id} rows={f.rows ?? 3} value={String(v ?? "")} onChange={(e) => upd(f.k)(e.target.value)} className="input" /> : <input id={id} type={f.type === "url" ? "url" : "text"} value={String(v ?? "")} onChange={(e) => upd(f.k)(e.target.value)} className="input" />}
                  {f.hint && <p className="hint">{f.hint}</p>}
                </div>
              );
            })}
            {group.key === "photos" && (
              <>
                <h3 className="border-b-2 border-charcoal pb-1 pt-4 font-heading text-lg font-extrabold">Page header backgrounds</h3>
                <p className="hint">Optional photo behind each page&apos;s title. Text sits on the left, so keep the subject to the right or set the focal point.</p>
                {pageHeaderRoutes.map(([path, name]) => {
                  const cur = s.photos.pageHeaders[path] ?? { imageId: null, focus: "50% 50%" };
                  const put = (patch: Partial<typeof cur>) => setS((x) => ({ ...x, photos: { ...x.photos, pageHeaders: { ...x.photos.pageHeaders, [path]: { ...cur, ...patch } } } }));
                  return <FocalImageField key={path} label={`${name} (${path})`} value={cur.imageId} onChange={(imageId) => put({ imageId })} focus={cur.focus} onFocus={(focus) => put({ focus })} crops={[{ label: "Desktop", aspect: "16 / 5" }, { label: "Phone", aspect: "4 / 3" }]} />;
                })}
                <p className="hint">A section in <a className="underline" href="/admin/pages">Pages</a> can also use its own photo instead of one of these. Progress photos are never chosen here: you pick them when you complete a day in your tracking app, and they appear only after you approve that day.</p>
              </>
            )}
            <button type="button" className="btn btn-primary" disabled={pending} onClick={() => save(group.key)}>{pending ? "Saving…" : `Save ${group.label.toLowerCase()}`}</button>
          </>
        )}
        {tab === "menu" && <MenuEditor menu={s.menu} routes={routes} onChange={(menu) => setS((x) => ({ ...x, menu }))} onSave={() => save("menu")} pending={pending} />}
      </div>
    </div>
  );
}

function MenuEditor({ menu, routes, onChange, onSave, pending }: { menu: SiteSettings["menu"]; routes: string[]; onChange: (m: SiteSettings["menu"]) => void; onSave: () => void; pending: boolean }) {
  const items = menu.items;
  const setItems = (next: MenuItem[]) => onChange({ ...menu, items: next });
  const patch = (i: number, p: Partial<MenuItem>) => setItems(items.map((it, j) => (j === i ? { ...it, ...p } : it)));
  const move = <T,>(a: T[], i: number, d: number) => { const c = [...a]; const [m] = c.splice(i, 1); c.splice(i + d, 0, m); return c; };
  const RouteSelect = ({ id, value, onPick }: { id: string; value: string; onPick: (v: string) => void }) => (
    <select id={id} value={value} onChange={(e) => onPick(e.target.value)} className="input w-44">{routes.map((r) => <option key={r} value={r}>{r}</option>)}</select>
  );
  return (
    <>
      <h2 className="font-heading text-xl font-extrabold">Main menu</h2>
      <p className="hint">Menu items with sub-links open as a dropdown on desktop and expand on phones. Links can only point to real pages on the site.</p>
      <ol className="space-y-3">
        {items.map((it, i) => (
          <li key={i} className="rounded border border-stone-200 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor={`mi-${i}`}>Menu label</label>
              <input id={`mi-${i}`} value={it.label} onChange={(e) => patch(i, { label: e.target.value })} className="input w-44 font-bold" />
              <label className="sr-only" htmlFor={`mh-${i}`}>Page</label>
              <RouteSelect id={`mh-${i}`} value={it.href} onPick={(href) => patch(i, { href })} />
              <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0} aria-label={`Move ${it.label} up`} onClick={() => setItems(move(items, i, -1))}>↑</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={i === items.length - 1} aria-label={`Move ${it.label} down`} onClick={() => setItems(move(items, i, 1))}>↓</button>
              <button type="button" className="btn btn-ghost btn-sm text-danger" aria-label={`Remove ${it.label}`} onClick={() => setItems(items.filter((_, j) => j !== i))}>✕</button>
            </div>
            <ul className="mt-2 space-y-1.5 border-l-4 border-signal pl-3">
              {it.children.map((c, ci) => (
                <li key={ci} className="flex flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor={`ci-${i}-${ci}`}>Sub-link label</label>
                  <input id={`ci-${i}-${ci}`} value={c.label} onChange={(e) => patch(i, { children: it.children.map((y, k) => (k === ci ? { ...y, label: e.target.value } : y)) })} className="input w-44" />
                  <label className="sr-only" htmlFor={`ch-${i}-${ci}`}>Sub-link page</label>
                  <RouteSelect id={`ch-${i}-${ci}`} value={c.href} onPick={(href) => patch(i, { children: it.children.map((y, k) => (k === ci ? { ...y, href } : y)) })} />
                  <button type="button" className="btn btn-ghost btn-sm" disabled={ci === 0} aria-label={`Move ${c.label} up`} onClick={() => patch(i, { children: move(it.children, ci, -1) })}>↑</button>
                  <button type="button" className="btn btn-ghost btn-sm text-danger" aria-label={`Remove ${c.label}`} onClick={() => patch(i, { children: it.children.filter((_, k) => k !== ci) })}>✕</button>
                </li>
              ))}
              <li><button type="button" className="btn btn-ghost btn-sm" onClick={() => patch(i, { children: [...it.children, { label: "New link", href: "/articles" }] })}>+ Sub-link</button></li>
            </ul>
          </li>
        ))}
      </ol>
      <div className="field max-w-xs"><label className="label" htmlFor="m-join">“Join” button label</label><input id="m-join" value={menu.joinLabel} onChange={(e) => onChange({ ...menu, joinLabel: e.target.value })} className="input" /></div>
      <div className="flex gap-2">
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setItems([...items, { label: "New item", href: "/articles", children: [] }])}>+ Menu item</button>
        <button type="button" className="btn btn-primary" disabled={pending} onClick={onSave}>{pending ? "Saving…" : "Save menu"}</button>
      </div>
    </>
  );
}

/** Add, remove, reorder and caption the photos of a gallery. Each photo needs alt text. */
function GalleryEditor({ label, hint, items, onChange }: { label: string; hint?: string; items: GalleryPhoto[]; onChange: (v: GalleryPhoto[]) => void }) {
  const [adding, setAdding] = useState(false);
  const patch = (i: number, p: Partial<GalleryPhoto>) => onChange(items.map((it, j) => (j === i ? { ...it, ...p } : it)));
  const move = (i: number, d: number) => { const c = [...items]; const [m] = c.splice(i, 1); c.splice(i + d, 0, m); onChange(c); };
  return (
    <fieldset className="rounded border border-stone-300 p-3">
      <legend className="label px-1">{label}</legend>
      {hint && <p className="hint mb-2">{hint}</p>}
      {items.length === 0 && <p className="text-sm text-stone-700">No photos yet — the section stays hidden on the site until you add one.</p>}
      <ol className="space-y-3">
        {items.map((it, i) => (
          <li key={it.imageId + i} className="grid gap-3 rounded bg-bone-200/60 p-2 sm:grid-cols-[minmax(0,260px)_1fr]">
            <FocalImageField label={`Photo ${i + 1}`} value={it.imageId} onChange={(id) => (id ? patch(i, { imageId: id }) : onChange(items.filter((_, j) => j !== i)))} focus={it.focus} onFocus={(focus) => patch(i, { focus })} crops={[{ label: "Gallery", aspect: "4 / 5" }]} />
            <div className="space-y-2">
              <div className="field"><label className="label" htmlFor={`g-${label}-${i}-a`}>Description (alt text, required)</label><input id={`g-${label}-${i}-a`} value={it.alt} onChange={(e) => patch(i, { alt: e.target.value })} className="input" /></div>
              <div className="field"><label className="label" htmlFor={`g-${label}-${i}-c`}>Caption (optional)</label><input id={`g-${label}-${i}-c`} value={it.caption ?? ""} maxLength={200} onChange={(e) => patch(i, { caption: e.target.value })} className="input" /></div>
              <div className="flex gap-1">
                <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move photo ${i + 1} earlier`}>↑</button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label={`Move photo ${i + 1} later`}>↓</button>
                <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={() => onChange(items.filter((_, j) => j !== i))}>Remove from gallery</button>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-3">
        {adding ? (
          <ImageField label="Add a photo" value={null} onChange={(id) => { if (id) onChange([...items, { imageId: id, alt: "", focus: "50% 35%" }]); setAdding(false); }} />
        ) : (
          <button type="button" className="btn btn-outline btn-sm" disabled={items.length >= 24} onClick={() => setAdding(true)}>+ Add photo</button>
        )}
      </div>
    </fieldset>
  );
}
