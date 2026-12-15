"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function MobileMenu({ items }: { items: { href: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => setOpen(false), [pathname]);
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
    <div className="xl:hidden">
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
        <nav id="mobile-nav" aria-label="Main" className="paper fixed inset-x-0 bottom-0 top-[68px] z-40 overflow-y-auto px-5 pb-10 pt-6 sm:top-[76px] xl:top-[92px]">
          <ul className="divide-y divide-stone-200">
            {items.map((i) => (
              <li key={i.href}>
                <Link
                  href={i.href}
                  aria-current={pathname === i.href ? "page" : undefined}
                  className="font-display block py-3.5 text-3xl aria-[current=page]:text-mission"
                >
                  {i.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-6 grid gap-3">
            <Link href="/newsletter" className="btn btn-primary w-full">Get The Daily Unchunk</Link>
            <Link href="/articles" className="btn btn-outline w-full">All Articles</Link>
          </div>
        </nav>
      )}
    </div>
  );
}
