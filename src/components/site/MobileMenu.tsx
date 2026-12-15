"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { MenuItem } from "@/lib/settings";
import { isActivePath } from "./NavLinks";

export function MobileMenu({ items, joinLabel }: { items: MenuItem[]; joinLabel: string }) {
  const [open, setOpen] = useState(false);
  // null = default (the group containing the current page is open); "__none" = all closed.
  const [expanded, setExpanded] = useState<string | null>(null);
  const groupOpen = (i: MenuItem) => expanded === i.label || (expanded === null && i.children.some((c) => isActivePath(pathname, c.href)));
  const pathname = usePathname();
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => { setOpen(false); setExpanded(null); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);
  return (
    <div className="lg:hidden">
      <button
        ref={btn}
        type="button"
        className="inline-flex h-11 w-11 items-center justify-center rounded-md text-mission hover:bg-charcoal/5"
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden className="relative block h-[18px] w-7">
          <span className={`absolute left-0 h-[3.5px] w-7 rounded-full bg-mission transition ${open ? "top-[7px] rotate-45" : "top-0"}`} />
          <span className={`absolute left-0 top-[7px] h-[3.5px] w-7 rounded-full bg-mission transition ${open ? "opacity-0" : ""}`} />
          <span className={`absolute left-0 h-[3.5px] w-7 rounded-full bg-mission transition ${open ? "top-[7px] -rotate-45" : "top-[14px]"}`} />
        </span>
      </button>
      {open && (
        <nav id="mobile-nav" aria-label="Main" className="paper fixed inset-x-0 bottom-0 top-[68px] z-40 overflow-y-auto px-5 pb-10 pt-6 sm:top-[76px]">
          <ul className="divide-y divide-stone-200">
            {items.map((i, n) =>
              i.children.length ? (
                <li key={i.label}>
                  <button
                    type="button"
                    aria-expanded={groupOpen(i)}
                    aria-controls={`mobile-group-${n}`}
                    onClick={() => setExpanded(groupOpen(i) ? "__none" : i.label)}
                    className="font-display flex w-full items-center justify-between py-3.5 text-left text-3xl"
                  >
                    {i.label}
                    <svg viewBox="0 0 12 8" width="18" height="12" aria-hidden className="text-mission transition [[aria-expanded=true]>&]:rotate-180"><path d="M1 1.5 6 6.5l5-5" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg>
                  </button>
                  <ul id={`mobile-group-${n}`} hidden={!groupOpen(i)} className="mb-3 space-y-1 border-l-4 border-signal pl-4">
                    {i.children.map((c) => (
                      <li key={c.href + c.label}>
                        <Link href={c.href} aria-current={pathname === c.href ? "page" : undefined} className="font-heading block py-2 text-lg font-bold aria-[current=page]:text-mission">
                          {c.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              ) : (
                <li key={i.label}>
                  <Link href={i.href} aria-current={pathname === i.href ? "page" : undefined} className="font-display block py-3.5 text-3xl aria-[current=page]:text-mission">
                    {i.label}
                  </Link>
                </li>
              ),
            )}
          </ul>
          <div className="mt-6 grid gap-3">
            <Link href="/newsletter#join" className="btn btn-primary w-full">{joinLabel}</Link>
          </div>
        </nav>
      )}
    </div>
  );
}
