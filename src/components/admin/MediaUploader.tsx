"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MEDIA_FOLDERS } from "@/shared/media-url";

export function MediaUploader() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  return (
    <form className="space-y-2" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      setBusy(true); setMsg(null);
      const r = await fetch("/api/admin/media", { method: "POST", body: new FormData(form) });
      const j = await r.json().catch(() => ({}));
      setBusy(false);
      if (!r.ok) return setMsg({ text: j.error ?? "Upload failed" });
      form.reset(); setMsg({ ok: true, text: "Uploaded." });
      router.push(`/admin/media?selected=${j.item.id}`);
      router.refresh();
    }}>
      <div className="field"><label className="label" htmlFor="up-f">Image</label><input id="up-f" name="file" type="file" required accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="input" /></div>
      <div className="field"><label className="label" htmlFor="up-a">Alt text</label><input id="up-a" name="alt" required className="input" placeholder="What's in the picture?" /></div>
      <div className="field"><label className="label" htmlFor="up-k">Kind</label><select id="up-k" name="kind" className="input"><option value="upload">General</option><option value="brand">Brand (logo, emblem)</option><option value="article">Article</option><option value="social">Social graphic</option></select></div>
      <div className="field"><label className="label" htmlFor="up-fo">Folder</label><select id="up-fo" name="folder" className="input"><option value="">None</option>{MEDIA_FOLDERS.map(([f, l]) => <option key={f} value={f}>{l}</option>)}</select></div>
      <button className="btn btn-primary btn-sm" disabled={busy}>{busy ? "Uploading…" : "Upload"}</button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-mission" : "text-danger"}`}>{msg.text}</p>}
      <p className="hint">Only upload photos you have the right to publish. Don&apos;t upload private progress photos here — use the tracker.</p>
    </form>
  );
}
