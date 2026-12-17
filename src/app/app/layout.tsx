import type { Metadata } from "next";
import { SignOutForm } from "@/components/app/SignOutForm";
import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { BottomNav, QuickLogButton, SideNav } from "@/components/app/nav";
import { BrandImage } from "@/components/brand/BrandImage";
import { canAccessAdmin, can } from "@/lib/auth/core";
import { MANAGE_LINKS } from "@/shared/app-nav";
import { SyncStatus } from "@/components/app/SyncStatus";
import { ServiceWorker } from "@/components/app/ServiceWorker";

export const metadata: Metadata = { title: { default: "My Operation", template: "%s · My Operation" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireTrackerPage("/app");
  const ctx = await getTrackerContext(user.id);
  const manage = MANAGE_LINKS.filter(([, , perm]) => can(user, perm as never)).map(([h, l]) => [h, l] as [string, string]);
  return (
    <div className="min-h-screen bg-bone">
      <div id="tracker-prefs" hidden data-disabled={JSON.stringify(ctx.prefs.disabledCategories)} />
      <a href="#app-main" className="skip-link">Skip to content</a>
      <header className="sticky top-0 z-30 border-b-2 border-charcoal bg-bone">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4">
          <Link href="/app" className="flex items-center gap-2" aria-label="My Operation home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" width={36} height={36} className="h-9 w-9" />
            <BrandImage asset="wordmark" height={34} alt="" className="hidden sm:block" />
            <span className="font-display text-2xl leading-none sm:text-xl sm:text-mission">My Operation</span>
          </Link>
          <div className="flex items-center gap-2">
            {ctx.dayNumber != null && ctx.dayNumber > 0 && <span className="hidden rounded-[2px] bg-mission px-2 py-1 text-xs font-bold uppercase tracking-wider text-white sm:inline">Day {ctx.dayNumber}</span>}
            <div className="hidden lg:block"><QuickLogButton /></div>
            {canAccessAdmin(user) && <Link href="/admin" className="btn btn-ghost btn-sm hidden sm:inline-flex">Admin</Link>}
            <SignOutForm className="btn btn-ghost btn-sm" />
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-7xl gap-8 px-4 pt-5">
        <SideNav disabled={ctx.prefs.disabledCategories} manage={manage} />
        <main id="app-main" className="min-w-0 flex-1 pb-28 lg:pb-12"><SyncStatus userId={user.id} units={{ weight: ctx.prefs.weightUnit === "LB" ? "lb" : "kg", volume: ctx.prefs.volumeUnit === "OZ" ? "oz" : "ml" }} />{children}</main>
      </div>
      <BottomNav />
      <ServiceWorker />
    </div>
  );
}
