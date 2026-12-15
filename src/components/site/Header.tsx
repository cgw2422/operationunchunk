import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { getSettings } from "@/lib/settings";
import { MobileMenu } from "./MobileMenu";
import { NavLinks } from "./NavLinks";

export async function Header() {
  const s = await getSettings();
  const items = s.navigation.items.filter((i) => i.visible);
  return (
    <header className="paper sticky top-0 z-50">
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:h-[76px] sm:px-6 xl:h-[92px]">
        <Logo size={92} priority className="relative z-10 shrink-0" imgClassName="h-[56px] w-auto sm:h-[66px] xl:h-[80px]" />
        <nav aria-label="Main" className="hidden xl:block">
          <NavLinks items={items} />
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/newsletter" className="btn btn-primary hidden gap-2 rounded-md sm:inline-flex">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden><path d="M7 4v16l13-8z" /></svg>
            Follow My Journey
          </Link>
          <MobileMenu items={items} />
        </div>
      </div>
      <div className="torn-edge pointer-events-none absolute inset-x-0 top-full" aria-hidden />
    </header>
  );
}
