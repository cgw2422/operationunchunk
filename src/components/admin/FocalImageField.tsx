"use client";
import { useRef } from "react";
import { ImageField } from "./MediaPicker";

export type Crop = { label: string; aspect: string };
export const HERO_CROPS: Crop[] = [{ label: "Desktop (right side)", aspect: "5 / 4" }, { label: "Phone (above headline)", aspect: "4 / 3" }];
export const CARD_CROPS: Crop[] = [{ label: "Wide", aspect: "16 / 10" }, { label: "Phone", aspect: "4 / 5" }];
export const PORTRAIT_CROPS: Crop[] = [{ label: "Portrait", aspect: "4 / 5" }, { label: "Square", aspect: "1 / 1" }];

function parse(focus: string | undefined): [number, number] {
  const m = /^(\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%$/.exec(focus ?? "");
  return m ? [Number(m[1]), Number(m[2])] : [50, 50];
}
const fmt = (x: number, y: number) => `${Math.round(Math.min(100, Math.max(0, x)))}% ${Math.round(Math.min(100, Math.max(0, y)))}%`;

/**
 * Image picker with a focal point. Click (or use the arrow keys on) the photo to mark what must stay in
 * frame; the previews show how the photo is cropped on wide screens and on phones.
 */
export function FocalImageField({
  label, hint, value, onChange, focus, onFocus, crops = HERO_CROPS,
}: { label: string; hint?: string; value: string | null; onChange: (id: string | null) => void; focus?: string; onFocus: (f: string) => void; crops?: Crop[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [x, y] = parse(focus);
  const setFromPointer = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    onFocus(fmt(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100));
  };
  const onKey = (e: React.KeyboardEvent) => {
    const d = e.shiftKey ? 10 : 2;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    onFocus(fmt(x + m[0], y + m[1]));
  };
  return (
    <div className="rounded-lg border border-stone-200 p-3">
      <ImageField label={label} value={value} onChange={onChange} />
      {hint && <p className="hint mt-1">{hint}</p>}
      {value && (
        <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-stone-700">Focal point: click the part of the photo that must stay in view</p>
            <div
              ref={box}
              role="slider"
              tabIndex={0}
              aria-label={`${label}: focal point`}
              aria-valuetext={`${Math.round(x)}% from the left, ${Math.round(y)}% from the top`}
              aria-valuenow={Math.round(x)}
              onPointerDown={setFromPointer}
              onKeyDown={onKey}
              className="relative mt-1 cursor-crosshair select-none overflow-hidden rounded border border-stone-300 focus-visible:outline-3 focus-visible:outline-signal"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/media/${value}`} alt="" draggable={false} className="block w-full" />
              <span aria-hidden className="pointer-events-none absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_2px_#F28C28,0_2px_8px_rgba(0,0,0,.5)]" style={{ left: `${x}%`, top: `${y}%` }} />
            </div>
            <p className="hint mt-1">Arrow keys nudge it (hold Shift for bigger steps). <button type="button" className="underline" onClick={() => onFocus("50% 50%")}>Reset to centre</button></p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-stone-700">How it will be cropped</p>
            <div className="mt-1 flex items-start gap-3">
              {crops.map((c) => (
                <figure key={c.label} className="min-w-0 flex-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/media/${value}`} alt="" className="w-full rounded border border-stone-300 object-cover" style={{ aspectRatio: c.aspect, objectPosition: fmt(x, y) }} />
                  <figcaption className="mt-1 text-center text-xs font-semibold text-stone-700">{c.label}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
