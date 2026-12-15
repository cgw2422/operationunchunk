"use client";
import { APP_NAV_GROUPS } from "@/shared/app-nav";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui";

const ICON: Record<string, string> = {
  home: "M3 11 12 3l9 8v10h-6v-6H9v6H3z",
  food: "M7 2v9a3 3 0 0 0 2 2.8V22h2v-8.2A3 3 0 0 0 13 11V2h-2v7h-1V2H9v7H8V2zm9 0c-1.7 0-3 2.2-3 5v6h2v9h2V2z",
  progress: "M3 20h18v2H3zM5 17l4-6 4 3 6-9 1.6 1.2-7.2 10.8-4-3-2.8 4.2z",
  more: "M5 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
};

export function BottomNav() {
  const p = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [p]);
  const item = (href: string, label: string, icon: string, match: (p: string) => boolean) => (
    <Link href={href} aria-current={match(p) ? "page" : undefined} className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[0.68rem] font-bold uppercase tracking-wider text-bone/75 aria-[current=page]:text-signal">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden><path d={ICON[icon]} /></svg>
      {label}
    </Link>
  );
  return (
    <>
      <nav aria-label="App" className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-charcoal bg-charcoal pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto flex h-16 max-w-lg items-stretch">
          {item("/app", "Home", "home", (x) => x === "/app")}
          {item("/app/nutrition", "Nutrition", "food", (x) => x.startsWith("/app/nutrition"))}
          <div className="flex flex-1 items-center justify-center">
            <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open} className="-mt-6 flex h-16 w-16 flex-col items-center justify-center rounded-full border-4 border-charcoal bg-signal text-charcoal shadow-lg">
              <span aria-hidden className="text-3xl font-black leading-none">+</span>
              <span className="text-[0.58rem] font-extrabold uppercase">Log</span>
            </button>
          </div>
          {item("/app/progress", "Progress", "progress", (x) => x.startsWith("/app/progress"))}
          {item("/app/more", "More", "more", (x) => x.startsWith("/app/more"))}
        </div>
      </nav>
      <QuickLogSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function QuickLogButton() {
  const [open, setOpen] = useState(false);
  const p = usePathname();
  useEffect(() => setOpen(false), [p]);
  return (
    <>
      <button type="button" className="btn btn-primary" onClick={() => setOpen(true)} aria-haspopup="dialog">+ Quick Log</button>
      <QuickLogSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export const QUICK_LOG: { href: string; label: string; emoji: string; cat?: string }[] = [
  { href: "/app/log/weight", label: "Weight", emoji: "⚖️", cat: "weight" },
  { href: "/app/nutrition/add", label: "Food", emoji: "🍽️", cat: "nutrition" },
  { href: "/app/water", label: "Water", emoji: "💧", cat: "water" },
  { href: "/app/log/activity?activityType=steps", label: "Steps", emoji: "👟", cat: "activity" },
  { href: "/app/workouts/new", label: "Workout", emoji: "🏋️", cat: "workouts" },
  { href: "/app/log/sleep", label: "Sleep", emoji: "😴", cat: "sleep" },
  { href: "/app/photos", label: "Progress photo", emoji: "📸", cat: "photos" },
  { href: "/app/log/health?kind=BLOOD_PRESSURE", label: "Blood pressure", emoji: "❤️", cat: "health" },
  { href: "/app/log/journal", label: "Reflection", emoji: "📝", cat: "journal" },
  { href: "/app/log/prayer", label: "Prayer", emoji: "🙏", cat: "faith" },
  { href: "/app/log/gratitude", label: "Gratitude", emoji: "🌄", cat: "faith" },
  { href: "/app/log/moment?kind=FAMILY_ACTIVITY", label: "Family activity", emoji: "👨‍👦", cat: "family" },
  { href: "/app/log/moment?kind=NON_SCALE_VICTORY", label: "Non-scale victory", emoji: "🏆", cat: "family" },
  { href: "/app/log/mood", label: "Mood & energy", emoji: "🙂", cat: "mood" },
  { href: "/app/log/measurement", label: "Measurement", emoji: "📏", cat: "measurements" },
];

export function QuickLogSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [disabled, setDisabled] = useState<string[]>([]);
  useEffect(() => {
    const el = document.getElementById("tracker-prefs");
    if (el) setDisabled(JSON.parse(el.dataset.disabled || "[]"));
  }, []);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/60 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Quick Log" className="w-full max-w-xl rounded-t-[10px] bg-bone p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:rounded-[6px]" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-3xl">Quick Log</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close" autoFocus>✕</button>
        </div>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {QUICK_LOG.filter((q) => !q.cat || !disabled.includes(q.cat)).map((q) => (
            <li key={q.href}>
              <Link href={q.href} className="flex h-full min-h-[84px] flex-col items-center justify-center gap-1 rounded-[4px] border-2 border-charcoal bg-[#fffdf8] p-2 text-center text-xs font-bold hover:bg-bone-200">
                <span aria-hidden className="text-2xl">{q.emoji}</span>
                {q.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function SideNav({ disabled }: { disabled: string[] }) {
  const p = usePathname();
  const groups = APP_NAV_GROUPS;
  return (
    <nav aria-label="App sections" className="hidden w-56 shrink-0 lg:block">
      <div className="sticky top-20 space-y-5 pb-10">
        {groups.map((g) => (
          <div key={g.title}>
            <p className="eyebrow !text-[0.68rem] text-stone-700">{g.title}</p>
            <ul className="mt-1.5 space-y-0.5">
              {g.items.filter(([, , c]) => !c || !disabled.includes(c)).map(([href, label]) => (
                <li key={href}>
                  <Link href={href} aria-current={(href === "/app" ? p === href : p.startsWith(href)) ? "page" : undefined} className={cx("block rounded-[3px] px-2.5 py-1.5 text-sm font-semibold hover:bg-bone-200", "aria-[current=page]:bg-charcoal aria-[current=page]:text-bone")}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
