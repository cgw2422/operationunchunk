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
        className="inline-flex h-11 w-11 items-center justify-center rounded-[3px] border-2 border-charcoal"
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden className="relative block h-3.5 w-5">
          <span className={`absolute left-0 h-[2.5px] w-5 bg-charcoal transition ${open ? "top-1.5 rotate-45" : "top-0"}`} />
          <span className={`absolute left-0 top-1.5 h-[2.5px] w-5 bg-charcoal transition ${open ? "opacity-0" : ""}`} />
          <span className={`absolute left-0 h-[2.5px] w-5 bg-charcoal transition ${open ? "top-1.5 -rotate-45" : "top-3"}`} />
        </span>
      </button>
      {open && (
        <nav id="mobile-nav" aria-label="Main" className="paper fixed inset-x-0 bottom-0 top-[72px] z-40 overflow-y-auto border-t-2 border-charcoal px-5 pb-10 pt-4">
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
