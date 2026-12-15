"use client";
import { useState, useTransition } from "react";
import { saveSettingsAction } from "@/app/admin/actions";
import { ImageField } from "./MediaPicker";
import { Alert, cx } from "@/components/ui";
import type { SiteSettings } from "@/lib/settings";

type F = { k: string; label: string; type?: "text" | "textarea" | "image" | "bool" | "url"; hint?: string };
const GROUPS: { key: keyof SiteSettings; label: string; fields: F[] }[] = [
  { key: "homepage", label: "Homepage", fields: [
    { k: "eyebrow", label: "Hero eyebrow" }, { k: "headline1", label: "Headline line 1" }, { k: "headline2", label: "Headline line 2" }, { k: "secondary", label: "Secondary headline" },
    { k: "supporting", label: "Supporting copy", type: "textarea" }, { k: "primaryCta", label: "Primary button (→ My Journey)" }, { k: "secondaryCta", label: "Secondary button (→ newsletter)" },
    { k: "heroImageId", label: "Hero photo — desktop (landscape, 2400×1200+). Branded landscape artwork is shown until you add one.", type: "image" },
    { k: "heroImageMobileId", label: "Hero photo — phone (portrait, 1200×1500+). Optional; the desktop photo is used if empty.", type: "image" },
    { k: "heroImageAlt", label: "Hero photo alt text (describe who and what is in the photo)" },
    { k: "whyImageId", label: "“Why” section photo (optional, landscape). Branded artwork is shown if empty.", type: "image" }, { k: "whyImageAlt", label: "“Why” photo alt text" },
    { k: "whyTitle", label: "“Why” section title" }, { k: "whyText", label: "“Why” section text", type: "textarea" },
    { k: "sections.mission", label: "Show Mission at a Glance", type: "bool" }, { k: "sections.pillars", label: "Show pillars", type: "bool" }, { k: "sections.why", label: "Show The Why", type: "bool" },
    { k: "sections.latestLog", label: "Show latest mission log", type: "bool" }, { k: "sections.articles", label: "Show latest articles", type: "bool" }, { k: "sections.videos", label: "Show videos", type: "bool" }, { k: "sections.newsletter", label: "Show newsletter signup", type: "bool" },
    { k: "pillars.0.title", label: "Pillar 1 title" }, { k: "pillars.0.text", label: "Pillar 1 text" }, { k: "pillars.1.title", label: "Pillar 2 title" }, { k: "pillars.1.text", label: "Pillar 2 text" }, { k: "pillars.2.title", label: "Pillar 3 title" }, { k: "pillars.2.text", label: "Pillar 3 text" },
  ] },
  { key: "brand", label: "Branding", fields: [{ k: "logoMediaId", label: "Logo override (optional — the approved Operation Unchunk logo is used by default)", type: "image" }, { k: "logoAlt", label: "Logo alt text" }, { k: "slogan", label: "Slogan" }, { k: "statement", label: "Brand statement" }] },
  { key: "scripture", label: "Foundational scripture", fields: [{ k: "reference", label: "Reference" }, { k: "text", label: "Text (KJV)", type: "textarea" }] },
  { key: "mission", label: "Mission", fields: [{ k: "statement", label: "Mission statement", type: "textarea" }] },
  { key: "newsletter", label: "Newsletter signup", fields: [{ k: "title", label: "Newsletter name" }, { k: "copy", label: "Signup copy", type: "textarea" }, { k: "buttonLabel", label: "Button label" }, { k: "consentText", label: "Consent checkbox text", type: "textarea" }, { k: "description", label: "Newsletter page description", type: "textarea" }] },
  { key: "social", label: "Social links", fields: [{ k: "tiktok", label: "TikTok", type: "url" }, { k: "youtube", label: "YouTube", type: "url" }, { k: "instagram", label: "Instagram", type: "url" }, { k: "facebook", label: "Facebook", type: "url" }] },
  { key: "contact", label: "Contact", fields: [{ k: "email", label: "Public contact email (optional)" }, { k: "note", label: "Contact note", type: "textarea" }] },
  { key: "footer", label: "Footer", fields: [{ k: "tagline", label: "Footer tagline" }] },
  { key: "seo", label: "SEO", fields: [{ k: "defaultTitle", label: "Default page title" }, { k: "titleSuffix", label: "Title suffix" }, { k: "defaultDescription", label: "Default description", type: "textarea" }, { k: "ogImageId", label: "Default social share image (1200×630)", type: "image" }] },
  { key: "progress", label: "Public progress", fields: [{ k: "showWeights", label: "Show weights publicly (if off, only non-weight stats appear)", type: "bool" }, { k: "showGoal", label: "Show goal weight", type: "bool" }, { k: "showPhotos", label: "Show approved progress photos", type: "bool" }] },
];

function get(o: unknown, path: string): unknown { return path.split(".").reduce<unknown>((a, k) => (a == null ? a : (a as Record<string, unknown>)[k]), o); }
function set<T>(o: T, path: string, v: unknown): T {
  const [h, ...rest] = path.split(".");
  const copy: Record<string, unknown> | unknown[] = Array.isArray(o) ? [...o] : { ...(o as Record<string, unknown>) };
  (copy as Record<string, unknown>)[h] = rest.length ? set((o as Record<string, unknown>)[h], rest.join("."), v) : v;
  return copy as T;
}

export function SettingsEditor({ settings, routes }: { settings: SiteSettings; routes: string[] }) {
  const [tab, setTab] = useState<string>("homepage");
  const [s, setS] = useState(settings);
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const group = GROUPS.find((g) => g.key === tab);
  const save = (key: keyof SiteSettings) => start(async () => { setMsg(null); const r = await saveSettingsAction(key, s[key]); setMsg(r.ok ? { ok: true, text: "Saved. Changes are live." } : { text: r.error ?? "Save failed" }); });
  return (
    <div className="grid gap-6 lg:grid-cols-[12rem_minmax(0,1fr)]">
      <nav aria-label="Settings groups"><ul className="flex flex-wrap gap-1 lg:flex-col">{[...GROUPS.map((g) => [g.key, g.label]), ["navigation", "Navigation"]].map(([k, l]) => <li key={k}><button type="button" aria-current={tab === k ? "page" : undefined} onClick={() => { setTab(k); setMsg(null); }} className={cx("w-full px-3 py-1.5 text-left text-sm font-semibold", tab === k ? "bg-charcoal text-bone" : "hover:bg-bone-200")}>{l}</button></li>)}</ul></nav>
      <div className="panel space-y-3 p-5">
        {msg && <Alert tone={msg.ok ? "success" : "error"}>{msg.text}</Alert>}
        {group && (
          <>
            <h2 className="font-heading text-xl font-extrabold">{group.label}</h2>
            {group.fields.map((f) => {
              const v = get(s[group.key], f.k);
              const id = `set-${group.key}-${f.k}`;
              const upd = (nv: unknown) => setS((x) => ({ ...x, [group.key]: set(x[group.key], f.k, nv) }));
              if (f.type === "bool") return <label key={f.k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!v} onChange={(e) => upd(e.target.checked)} /> {f.label}</label>;
              if (f.type === "image") return <ImageField key={f.k} label={f.label} value={(v as string) ?? null} onChange={upd} />;
              return <div key={f.k} className="field"><label className="label" htmlFor={id}>{f.label}</label>{f.type === "textarea" ? <textarea id={id} rows={3} value={String(v ?? "")} onChange={(e) => upd(e.target.value)} className="input" /> : <input id={id} type={f.type === "url" ? "url" : "text"} value={String(v ?? "")} onChange={(e) => upd(e.target.value)} className="input" />}</div>;
            })}
            <button type="button" className="btn btn-primary" disabled={pending} onClick={() => save(group.key)}>{pending ? "Saving…" : `Save ${group.label.toLowerCase()}`}</button>
          </>
        )}
        {tab === "navigation" && (
          <>
            <h2 className="font-heading text-xl font-extrabold">Main navigation</h2>
            <p className="hint">Links can only point to real pages on the site, so the menu never has broken links. The shop is not available.</p>
            <ol className="space-y-2">{s.navigation.items.map((it, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor={`nl-${i}`}>Label</label><input id={`nl-${i}`} value={it.label} onChange={(e) => setS((x) => ({ ...x, navigation: { items: x.navigation.items.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)) } }))} className="input w-48" />
                <label className="sr-only" htmlFor={`nh-${i}`}>Page</label><select id={`nh-${i}`} value={it.href} onChange={(e) => setS((x) => ({ ...x, navigation: { items: x.navigation.items.map((y, j) => (j === i ? { ...y, href: e.target.value } : y)) } }))} className="input w-48">{routes.map((r) => <option key={r} value={r}>{r}</option>)}</select>
                <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={it.visible} onChange={(e) => setS((x) => ({ ...x, navigation: { items: x.navigation.items.map((y, j) => (j === i ? { ...y, visible: e.target.checked } : y)) } }))} /> Visible</label>
                <button type="button" className="btn btn-ghost btn-sm" disabled={i === 0} aria-label="Move up" onClick={() => setS((x) => { const a = [...x.navigation.items]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; return { ...x, navigation: { items: a } }; })}>↑</button>
                <button type="button" className="btn btn-ghost btn-sm text-danger" aria-label="Remove" onClick={() => setS((x) => ({ ...x, navigation: { items: x.navigation.items.filter((_, j) => j !== i) } }))}>✕</button>
              </li>))}</ol>
            <div className="flex gap-2"><button type="button" className="btn btn-outline btn-sm" onClick={() => setS((x) => ({ ...x, navigation: { items: [...x.navigation.items, { href: "/articles", label: "Articles", visible: true }] } }))}>+ Add link</button>
              <button type="button" className="btn btn-primary" disabled={pending} onClick={() => save("navigation")}>{pending ? "Saving…" : "Save navigation"}</button></div>
          </>
        )}
      </div>
    </div>
  );
}
