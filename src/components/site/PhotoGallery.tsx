"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { mediaSrcSet, mediaUrl } from "@/shared/media-url";

export interface GalleryItem { imageId: string; alt: string; caption?: string; focus?: string }

const TILT = ["md:-rotate-[1.6deg]", "md:rotate-[1.2deg]", "md:-rotate-[0.6deg]", "md:rotate-[1.8deg]"];

/**
 * A small family-album style gallery: polaroid prints with optional captions. Each print opens a
 * lightbox (native <dialog>: Escape closes, arrow keys move between photos, focus returns to the print).
 */
export function PhotoGallery({ items, label }: { items: GalleryItem[]; label: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const open = (i: number, el: HTMLButtonElement) => { opener.current = el; setIndex(i); };
  const close = useCallback(() => setIndex(null), []);
  const step = useCallback((d: number) => setIndex((i) => (i === null ? i : (i + d + items.length) % items.length)), [items.length]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (index !== null && !d.open) d.showModal();
    if (index === null && d.open) { d.close(); opener.current?.focus(); }
  }, [index]);

  const cols = items.length === 1 ? "grid-cols-1 max-w-sm" : items.length === 2 ? "grid-cols-2 max-w-3xl" : "grid-cols-2 lg:grid-cols-3";
  const current = index === null ? null : items[index];
  return (
    <>
      <ul className={`mx-auto mt-6 grid gap-5 sm:gap-8 ${cols}`} aria-label={label}>
        {items.map((p, i) => (
          <li key={p.imageId + i}>
            <figure className={`polaroid relative transition-transform duration-200 hover:rotate-0 hover:scale-[1.02] ${TILT[i % TILT.length]}`}>
              <button type="button" onClick={(e) => open(i, e.currentTarget)} className="group block w-full cursor-zoom-in focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-signal" aria-label={`Enlarge photo: ${p.alt}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={mediaUrl(p.imageId, 640)}
                  srcSet={mediaSrcSet(p.imageId, 1080)}
                  sizes="(min-width: 1024px) 300px, (min-width: 640px) 45vw, 46vw"
                  alt={p.alt}
                  loading="lazy"
                  decoding="async"
                  style={{ objectPosition: p.focus || "50% 35%" }}
                  className="aspect-[4/5] w-full object-cover"
                />
              </button>
              {p.caption && <figcaption className="-mb-3 mt-2 text-center leading-snug font-heading text-[13px] font-bold italic text-charcoal/80 sm:text-sm">{p.caption}</figcaption>}
            </figure>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        aria-label={current ? `Photo: ${current.alt}` : "Photo"}
        onClose={close}
        onClick={(e) => { if (e.target === e.currentTarget) close(); }}
        onKeyDown={(e) => { if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); }}
        className="m-auto max-h-[94vh] w-[min(94vw,1100px)] bg-transparent p-0 backdrop:bg-charcoal/90"
      >
        {current && (
          <figure className="polaroid mx-auto w-fit max-w-full !pb-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mediaUrl(current.imageId, 1440)} srcSet={mediaSrcSet(current.imageId)} sizes="94vw" alt={current.alt} className="mx-auto max-h-[76vh] w-auto max-w-full object-contain" />
            <figcaption className="mt-3 flex items-center justify-between gap-3">
              <span className="font-heading text-sm font-bold italic text-charcoal/85">{current.caption || current.alt}</span>
              <span className="flex shrink-0 gap-1">
                {items.length > 1 && <>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => step(-1)} aria-label="Previous photo">←</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => step(1)} aria-label="Next photo">→</button>
                </>}
                <button type="button" className="btn btn-dark btn-sm" onClick={close} autoFocus>Close</button>
              </span>
            </figcaption>
          </figure>
        )}
      </dialog>
    </>
  );
}
