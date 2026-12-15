"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ADMIN_NAV } from "@/shared/admin-nav";
import { cx } from "@/components/ui";

export function AdminNav({ perms, mode }: { perms: string[]; mode: "mobile" | "desktop" }) {
  const p = usePathname();
  const [open, setOpen] = useState(false);
  const groups = ADMIN_NAV.map((g) => ({ ...g, items: g.items.filter(([, , perm]) => !perm || perms.includes(perm)) })).filter((g) => g.items.length);
  const active = (href: string) => (href === "/admin" ? p === href : p === href || p.startsWith(`${href}/`)) && !(href === "/admin/newsletters" && /\/admin\/newsletters\/(templates|welcome)/.test(p));
  const list = (
    <div className="space-y-5">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="eyebrow !text-[0.66rem] text-stone">{g.title}</p>
          <ul className="mt-1 space-y-0.5">{g.items.map(([href, label]) => (
            <li key={href}><Link href={href} onClick={() => setOpen(false)} aria-current={active(href) ? "page" : undefined} className={cx("block px-2.5 py-1.5 text-sm font-semibold text-bone/85 hover:bg-white/10", "aria-[current=page]:bg-signal aria-[current=page]:text-charcoal")}>{label}</Link></li>
          ))}</ul>
        </div>
      ))}
    </div>
  );
  if (mode === "desktop") return <nav aria-label="Admin" className="canvas-dark sticky top-14 hidden h-[calc(100vh-3.5rem)] w-60 shrink-0 overflow-y-auto p-5 lg:block">{list}</nav>;
  return (
    <>
      <button type="button" className="btn btn-ghost btn-sm text-bone lg:hidden" aria-expanded={open} aria-controls="admin-nav-mobile" onClick={() => setOpen(!open)}>☰ Menu</button>
      {open && <nav id="admin-nav-mobile" aria-label="Admin" className="canvas-dark fixed inset-x-0 top-14 z-40 max-h-[calc(100vh-3.5rem)] overflow-y-auto p-5 lg:hidden">{list}</nav>}
    </>
  );
}
