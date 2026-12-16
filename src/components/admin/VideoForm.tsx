"use client";
import { useState } from "react";
import { ImageField } from "./MediaPicker";
import { SubmitButton } from "@/components/ui/client";
import { saveVideoAction } from "@/app/admin/actions";

export interface VideoData { id?: string; title: string; description: string | null; platform: string; url: string; thumbnailId: string | null; publishedAt: string | null; category: string | null; tags: string[]; featured: boolean; showOnHomepage: boolean; isPublished: boolean; dayNumber: number | null; viewCount: number | null; source?: string }

export function VideoForm({ v }: { v: VideoData }) {
  const [thumb, setThumb] = useState<string | null>(v.thumbnailId);
  const synced = v.source === "tiktok_api";
  return (
    <form action={saveVideoAction} className="panel max-w-3xl space-y-3 p-5">
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <input type="hidden" name="thumbnailId" value={thumb ?? ""} />
      <div className="field"><label className="label" htmlFor="v-url">Video URL</label><input id="v-url" name="url" type="url" required defaultValue={v.url} readOnly={synced} className="input" placeholder="https://www.tiktok.com/@operationunchunk/video/…" />{synced && <p className="hint">Imported from TikTok. The link is managed by sync.</p>}</div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="field"><label className="label" htmlFor="v-t">Title</label><input id="v-t" name="title" required defaultValue={v.title} className="input" />{synced && <p className="hint">Your edited title is kept. Sync never overwrites it.</p>}</div>
        <div className="field"><label className="label" htmlFor="v-p">Platform</label><select id="v-p" name="platform" defaultValue={v.platform} className="input"><option value="TIKTOK">TikTok</option><option value="YOUTUBE">YouTube</option><option value="INSTAGRAM">Instagram</option><option value="FACEBOOK">Facebook</option></select></div>
      </div>
      <div className="field"><label className="label" htmlFor="v-d">Description</label><textarea id="v-d" name="description" rows={3} defaultValue={v.description ?? ""} className="input" /></div>
      <ImageField label="Thumbnail (public image, 9:16 works best)" value={thumb} onChange={setThumb} />
      {synced && <p className="hint -mt-1">A thumbnail you choose overrides TikTok&apos;s cover. Remove it and the next sync restores TikTok&apos;s cover.</p>}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="field"><label className="label" htmlFor="v-pd">Posted on</label><input id="v-pd" name="publishedAt" type="date" defaultValue={v.publishedAt ?? ""} className="input" /></div>
        <div className="field"><label className="label" htmlFor="v-dn">Mission day</label><input id="v-dn" name="dayNumber" type="number" min={1} defaultValue={v.dayNumber ?? ""} className="input" /></div>
        <div className="field"><label className="label" htmlFor="v-c">Category</label><input id="v-c" name="category" defaultValue={v.category ?? ""} className="input" /></div>
        <div className="field"><label className="label" htmlFor="v-tg">Tags</label><input id="v-tg" name="tags" defaultValue={v.tags.join(", ")} className="input" /></div>
      </div>
      <div className="field"><label className="label" htmlFor="v-vc">Verified view count (optional)</label><input id="v-vc" name="viewCount" type="number" min={0} defaultValue={v.viewCount ?? ""} className="input w-48" /><p className="hint">Leave blank unless you just checked the number on the platform. It&apos;s shown with today&apos;s date.</p></div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="isPublished" defaultChecked={v.isPublished} /> Published</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="showOnHomepage" defaultChecked={v.showOnHomepage} /> Show on homepage</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="featured" defaultChecked={v.featured} /> Featured</label>
      </div>
      <SubmitButton className="btn btn-primary">Save video</SubmitButton>
    </form>
  );
}
