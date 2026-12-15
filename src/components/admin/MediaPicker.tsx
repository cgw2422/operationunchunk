"use client";
import { useCallback, useEffect, useState } from "react";
import { Modal } from "@/components/ui/client";

export interface MediaItem { id: string; alt: string | null; width?: number | null; height?: number | null }

export function MediaPicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (m: MediaItem) => void }) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const load = useCallback(async (query = "") => {
    const r = await fetch(`/api/admin/media?q=${encodeURIComponent(query)}`);
    if (r.ok) setItems((await r.json()).items);
  }, []);
  useEffect(() => { if (open) void load(); }, [open, load]);
  async function upload(fd: FormData) {
    setBusy(true); setErr("");
    const r = await fetch("/api/admin/media", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error ?? "Upload failed");
    onPick(j.item);
  }
  return (
    <Modal open={open} onClose={onClose} title="Choose an image" wide>
      <form className="mb-4 grid gap-2 border-b border-stone-200 pb-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); void upload(new FormData(e.currentTarget)); }}>
        <div className="field"><label className="label" htmlFor="mp-file">Upload new (public)</label><input id="mp-file" name="file" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" required className="input" /></div>
        <div className="field"><label className="label" htmlFor="mp-alt">Alt text</label><input id="mp-alt" name="alt" required className="input" placeholder="Describe the image" /></div>
        <button className="btn btn-primary" disabled={busy}>{busy ? "Uploading…" : "Upload"}</button>
        {err && <p role="alert" className="text-sm text-danger sm:col-span-3">{err}</p>}
        <p className="hint sm:col-span-3">Uploads are re-encoded and location/camera metadata is removed. Library images are public — don&apos;t upload private photos here.</p>
      </form>
      <div className="mb-3 flex gap-2"><label htmlFor="mp-q" className="sr-only">Search images</label><input id="mp-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by description, folder (e.g. family) or tag" className="input" /><button type="button" className="btn btn-outline" onClick={() => load(q)}>Search</button></div>
      {items.length === 0 ? <p className="text-sm text-stone-700">No images yet.</p> : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {items.map((m) => (
            <li key={m.id}><button type="button" onClick={() => onPick(m)} className="block w-full border-2 border-transparent hover:border-signal focus-visible:border-signal" aria-label={`Use image: ${m.alt || "no alt text"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/media/${m.id}?w=320`} alt="" className="aspect-square w-full object-cover" loading="lazy" />
            </button></li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

export function ImageField({ label, value, onChange }: { label: string; value: string | null; onChange: (id: string | null) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="flex items-center gap-3">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/media/${value}`} alt="" className="h-16 w-24 border border-stone-300 object-cover" />
        ) : <span className="grid h-16 w-24 place-items-center border border-dashed border-stone-300 text-xs text-stone-700">None</span>}
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(true)}>{value ? "Change" : "Choose"}</button>
        {value && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(null)}>Remove</button>}
      </div>
      <MediaPicker open={open} onClose={() => setOpen(false)} onPick={(m) => { onChange(m.id); setOpen(false); }} />
    </div>
  );
}
