"use client";
import { useState } from "react";
import { ImageField } from "./MediaPicker";
import { SubmitButton } from "@/components/ui/client";
import { addTikTokUrlAction } from "@/app/admin/videos/actions";

/** Manual fallback: add a single TikTok video by its link. */
export function TikTokUrlForm() {
  const [thumb, setThumb] = useState<string | null>(null);
  return (
    <form action={addTikTokUrlAction} className="space-y-3" aria-label="Add a TikTok video by URL">
      <input type="hidden" name="thumbnailId" value={thumb ?? ""} />
      <div className="field"><label className="label" htmlFor="tt-url">TikTok video link</label><input id="tt-url" name="url" type="url" required className="input" placeholder="https://www.tiktok.com/@operationunchunk/video/7…" /><p className="hint">In TikTok tap Share → Copy link. Short vm.tiktok.com links work too. Duplicates are detected by the video ID.</p></div>
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <div className="field"><label className="label" htmlFor="tt-title">Title</label><input id="tt-title" name="title" required maxLength={200} className="input" /><p className="hint">Required: TikTok doesn&apos;t share titles for links added by hand.</p></div>
        <div className="field"><label className="label" htmlFor="tt-date">Posted on</label><input id="tt-date" name="publishedAt" type="date" className="input" /><p className="hint">Blank = read from the video ID.</p></div>
      </div>
      <ImageField label="Thumbnail (optional, 9:16 works best)" value={thumb} onChange={setThumb} />
      <SubmitButton className="btn btn-primary btn-sm">Add video</SubmitButton>
    </form>
  );
}
