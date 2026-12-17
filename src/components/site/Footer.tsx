import Link from "next/link";
import { BrandImage } from "@/components/brand/BrandImage";
import { getSettings } from "@/lib/settings";
import { SocialLinks } from "./SocialLinks";

export async function Footer() {
  const s = await getSettings();
  // Every page in the menu, once: top-level pages plus their sub-pages.
  const seen = new Set<string>();
  const items = s.menu.items.flatMap((i) => [i, ...i.children]).filter((i) => (seen.has(i.href) ? false : (seen.add(i.href), true)));
  const extra = [
    { href: "/newsletter", label: s.newsletter.title },
    { href: "/contact", label: "Contact" },
  ].filter((e) => !items.some((i) => i.href === e.href));
  return (
    <footer className="mt-auto text-bone">
      {/* forest and mountain band from the approved mockup, blending into the footer green */}
      <div aria-hidden className="h-[110px] bg-[url('/brand/art/forest-band-mobile.svg')] bg-cover bg-bottom sm:h-[150px] sm:bg-[url('/brand/art/forest-band.svg')] lg:h-[170px]" />
      <div className="canvas-forest -mt-px">
        <div className="mx-auto grid max-w-[1440px] items-center gap-7 px-5 pb-8 pt-2 text-center sm:px-8 lg:grid-cols-[auto_1fr_auto] lg:gap-10 lg:pt-0 lg:text-left">
          <Link href="/" aria-label="Operation Unchunk — home" className="mx-auto inline-block lg:mx-0">
            <BrandImage asset="wordmark" height={84} alt="" />
          </Link>
          <p className="font-nav flex items-center justify-center gap-3 whitespace-nowrap text-lg tracking-[0.1em] sm:gap-4 sm:text-2xl sm:tracking-[0.12em]">
            <span aria-hidden className="h-[3px] w-7 shrink-0 rounded-full bg-signal sm:w-16" />
            {s.brand.slogan}
            <span aria-hidden className="h-[3px] w-7 shrink-0 rounded-full bg-signal sm:w-16" />
          </p>
          <nav aria-label="Footer">
            <ul className="flex max-w-md flex-wrap justify-center gap-x-5 gap-y-2 text-[0.9rem] font-semibold lg:justify-end">
              {items.map((i) => (
                <li key={i.href}><Link className="hover:text-signal" href={i.href}>{i.label}</Link></li>
              ))}
              {extra.map((i) => (
                <li key={i.href}><Link className="hover:text-signal" href={i.href}>{i.label}</Link></li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="mx-auto flex max-w-[1440px] flex-col items-center gap-4 px-5 pb-6 sm:px-8 lg:flex-row lg:justify-between">
          <p className="text-sm text-bone/85">{s.footer.tagline}</p>
          <SocialLinks social={s.social} />
        </div>
        <div className="border-t border-bone/15">
          <div className="mx-auto flex max-w-[1440px] flex-col items-center gap-3 px-5 py-5 text-xs text-bone/75 sm:px-8 lg:flex-row lg:justify-between">
            <p>© {new Date().getFullYear()} Operation Unchunk. All rights reserved.</p>
            <ul className="flex flex-wrap justify-center gap-4">
              <li><Link className="hover:text-signal" href="/newsletter">The Daily UnChunk</Link></li>
              <li><Link className="hover:text-signal" href="/privacy">Privacy Policy</Link></li>
              <li><Link className="hover:text-signal" href="/terms">Terms of Use</Link></li>
              <li><Link className="hover:text-signal" href="/health-disclaimer">Health Disclaimer</Link></li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
