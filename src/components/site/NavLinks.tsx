"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { MenuItem } from "@/lib/settings";

export function isActivePath(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}
const itemActive = (pathname: string, i: MenuItem) => isActivePath(pathname, i.href) || i.children.some((c) => isActivePath(pathname, c.href));

const TOP =
  "font-nav relative flex items-center gap-1 whitespace-nowrap px-2.5 py-2 text-[1.02rem] text-charcoal hover:text-mission data-[active=true]:after:absolute data-[active=true]:after:inset-x-2.5 data-[active=true]:after:bottom-0.5 data-[active=true]:after:h-[3px] data-[active=true]:after:rounded-full data-[active=true]:after:bg-signal 2xl:px-3.5 2xl:text-[1.08rem]";

/**
 * Desktop main menu. Items with children are disclosure buttons (WAI-ARIA disclosure navigation pattern):
 * click, Enter or Space toggles; Escape closes and returns focus; hovering opens on pointer devices.
 */
export function NavLinks({ items }: { items: MenuItem[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState<number | null>(null);
  const root = useRef<HTMLUListElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => setOpen(null), [pathname]);
  useEffect(() => {
    if (open === null) return;
    const onDoc = (e: MouseEvent | FocusEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(null); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const btn = root.current?.querySelector<HTMLButtonElement>(`[data-menu-button="${open}"]`);
      setOpen(null);
      btn?.focus();
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("focusin", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("focusin", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);
  const hover = (i: number | null) => (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (i === null) closeTimer.current = setTimeout(() => setOpen(null), 160);
    else setOpen(i);
  };
  return (
    <ul ref={root} className="flex items-center">
      {items.map((item, i) => {
        const active = itemActive(pathname, item);
        if (!item.children.length)
          return (
            <li key={item.label}>
              <Link href={item.href} aria-current={isActivePath(pathname, item.href) ? "page" : undefined} data-active={isActivePath(pathname, item.href)} className={TOP}>
                {item.label}
              </Link>
            </li>
          );
        const id = `menu-${i}`;
        const isOpen = open === i;
        return (
          <li key={item.label} className="relative" onPointerEnter={hover(i)} onPointerLeave={hover(null)}>
            <button
              type="button"
              data-menu-button={i}
              aria-expanded={isOpen}
              aria-controls={id}
              data-active={active}
              className={TOP}
              onClick={() => setOpen(isOpen ? null : i)}
            >
              {item.label}
              <svg viewBox="0 0 12 8" width="10" height="7" aria-hidden className={`transition ${isOpen ? "rotate-180" : ""}`}><path d="M1 1.5 6 6.5l5-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
            </button>
            <ul
              id={id}
              hidden={!isOpen}
              className="absolute left-0 top-full z-50 min-w-[15rem] rounded-lg border border-stone-200 bg-[#fffdf8] py-2 shadow-[0_14px_30px_-12px_rgba(32,35,30,.45)]"
            >
              {item.children.map((c) => (
                <li key={c.href + c.label}>
                  <Link
                    href={c.href}
                    aria-current={pathname === c.href ? "page" : undefined}
                    className="block px-4 py-2 font-heading text-[0.95rem] font-bold text-charcoal hover:bg-bone-200 hover:text-mission focus-visible:bg-bone-200 aria-[current=page]:text-mission"
                  >
                    {c.label}
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
