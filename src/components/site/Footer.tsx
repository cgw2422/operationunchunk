import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { MountainArt } from "@/components/brand/Art";
import { getSettings } from "@/lib/settings";
import { NewsletterForm } from "./NewsletterForm";
import { SocialLinks } from "./SocialLinks";

export async function Footer() {
  const s = await getSettings();
  const items = s.navigation.items.filter((i) => i.visible);
  return (
    <footer className="mt-auto">
      <MountainArt className="block h-24 w-full overflow-hidden sm:h-36 [&>svg]:h-full [&>svg]:w-full" seed={11} />
      <div className="canvas-dark text-bone">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:px-6 md:grid-cols-[1.2fr_1fr_1.3fr]">
          <div>
            <Logo size={72} dark />
            <p className="font-display mt-4 text-3xl text-signal">{s.brand.slogan}</p>
            <p className="mt-2 text-sm text-bone/80">{s.footer.tagline}</p>
            <SocialLinks social={s.social} className="mt-5" />
          </div>
          <nav aria-label="Footer">
            <p className="eyebrow text-signal">Explore</p>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {items.map((i) => (
                <li key={i.href}><Link className="hover:text-signal" href={i.href}>{i.label}</Link></li>
              ))}
              <li><Link className="hover:text-signal" href="/articles">Articles</Link></li>
              <li><Link className="hover:text-signal" href="/recipes">Recipes</Link></li>
              <li><Link className="hover:text-signal" href="/milestones">Milestones</Link></li>
              <li><Link className="hover:text-signal" href="/contact">Contact</Link></li>
            </ul>
          </nav>
          <div>
            <p className="eyebrow text-signal">{s.newsletter.title}</p>
            <p className="mt-2 text-sm text-bone/85">Free, straight to your inbox.</p>
            <div className="mt-3"><NewsletterForm source="footer" dark compact consentText={s.newsletter.consentText} buttonLabel={s.newsletter.buttonLabel} /></div>
          </div>
        </div>
        <div className="border-t border-bone/15">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-5 text-xs text-bone/70 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p>© {new Date().getFullYear()} Operation Unchunk. All rights reserved.</p>
            <ul className="flex flex-wrap gap-4">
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
