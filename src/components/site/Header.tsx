import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { getSettings } from "@/lib/settings";
import { MobileMenu } from "./MobileMenu";

export async function Header() {
  const s = await getSettings();
  const items = s.navigation.items.filter((i) => i.visible);
  return (
    <header className="paper sticky top-0 z-50 border-b-2 border-charcoal/90">
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo size={52} />
        <nav aria-label="Main" className="hidden xl:block">
          <ul className="flex items-center gap-0.5">
            {items.filter((i) => i.href !== "/").map((i) => (
              <li key={i.href}>
                <Link href={i.href} className="whitespace-nowrap rounded-[3px] px-1.5 py-2 font-heading text-[0.72rem] font-extrabold uppercase tracking-[0.05em] hover:text-mission 2xl:px-2.5 2xl:text-[0.78rem]">
                  {i.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/newsletter" className="btn btn-primary hidden sm:inline-flex">Follow My Journey</Link>
          <MobileMenu items={items} />
        </div>
      </div>
    </header>
  );
}
