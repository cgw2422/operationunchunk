"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ items }: { items: { href: string; label: string }[] }) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));
  return (
    <ul className="flex items-center">
      {items.map((i) => (
        <li key={i.href}>
          <Link
            href={i.href}
            aria-current={isActive(i.href) ? "page" : undefined}
            className="font-nav relative block whitespace-nowrap px-2 py-2 text-[1.02rem] text-charcoal hover:text-mission aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-2 aria-[current=page]:after:bottom-0.5 aria-[current=page]:after:h-[3px] aria-[current=page]:after:rounded-full aria-[current=page]:after:bg-signal 2xl:px-3 2xl:text-[1.08rem]"
          >
            {i.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
