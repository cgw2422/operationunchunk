import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { getSettings } from "@/lib/settings";
import { MobileMenu } from "./MobileMenu";
import { NavLinks } from "./NavLinks";

export async function Header() {
  const s = await getSettings();
  const { items, joinLabel } = s.menu;
  return (
    <header className="paper sticky top-0 z-50">
      <a href="#main" className="skip-link">Skip to content</a>
      <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:h-[76px] sm:px-6 lg:h-[88px] xl:h-[92px]">
        <Logo size={92} priority className="relative z-10 shrink-0" imgClassName="h-[56px] w-auto sm:h-[66px] lg:h-[74px] xl:h-[80px]" sizesAttr="(min-width: 1280px) 146px, (min-width: 1024px) 135px, (min-width: 640px) 120px, 102px" />
        <nav aria-label="Main" className="hidden lg:block">
          <NavLinks items={items} />
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/newsletter#join" className="btn btn-primary gap-2 rounded-md max-sm:min-h-10 max-sm:px-3 max-sm:text-[0.8rem]">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden className="max-[380px]:hidden"><rect x="3" y="5" width="18" height="14" rx="1.5" /><path d="m3.5 6 8.5 7 8.5-7" /></svg>
            {joinLabel}
          </Link>
          <MobileMenu items={items} joinLabel={joinLabel} />
        </div>
      </div>
      <div className="torn-edge pointer-events-none absolute inset-x-0 top-full" aria-hidden />
    </header>
  );
}
