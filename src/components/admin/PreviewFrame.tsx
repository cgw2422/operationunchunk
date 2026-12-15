"use client";
import { useState } from "react";
import { cx } from "@/components/ui";

/** Desktop / tablet / mobile preview toggle around an iframe. */
export function PreviewFrame({ src, title = "Preview" }: { src: string; title?: string }) {
  const [w, setW] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const width = { desktop: "100%", tablet: "820px", mobile: "390px" }[w];
  return (
    <div>
      <div role="group" aria-label="Preview width" className="mb-3 flex gap-2">
        {(["desktop", "tablet", "mobile"] as const).map((k) => <button key={k} type="button" aria-pressed={w === k} onClick={() => setW(k)} className={cx("btn btn-sm", w === k ? "btn-dark" : "btn-outline")}>{k}</button>)}
      </div>
      <div className="flex justify-center bg-stone-200 p-3"><iframe title={title} src={src} style={{ width }} className="h-[80vh] max-w-full border-2 border-charcoal bg-white" /></div>
    </div>
  );
}
