import Link from "next/link";
import { SignOutForm } from "@/components/app/SignOutForm";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { APP_NAV_GROUPS, MANAGE_LINKS } from "@/shared/app-nav";
import { canAccessAdmin, can } from "@/lib/auth/core";

export const metadata = { title: "More" };

export default async function MorePage() {
  const u = await requireTrackerPage("/app/more");
  const ctx = await getTrackerContext(u.id);
  const disabled: string[] = ctx.prefs.disabledCategories;
  return (
    <div className="space-y-5">
      <h1 className="font-display text-5xl">More</h1>
      {APP_NAV_GROUPS.map((g) => (
        <section key={g.title} aria-labelledby={`g-${g.title}`}>
          <h2 id={`g-${g.title}`} className="eyebrow text-stone-700">{g.title}</h2>
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {g.items.filter(([, , c]) => !c || !disabled.includes(c)).map(([href, label]) => (
              <li key={href}><Link href={href} className="panel block min-h-12 p-3 font-heading font-extrabold hover:border-charcoal">{label}</Link></li>
            ))}
          </ul>
        </section>
      ))}
      {MANAGE_LINKS.some(([, , p]) => can(u, p as never)) && (
        <section aria-labelledby="g-manage">
          <h2 id="g-manage" className="eyebrow text-stone-700">Manage the website</h2>
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {MANAGE_LINKS.filter(([, , p]) => can(u, p as never)).map(([href, label]) => (
              <li key={href}><Link href={href} className="panel block min-h-12 p-3 font-heading font-extrabold hover:border-charcoal">{label}</Link></li>
            ))}
          </ul>
        </section>
      )}
      <section className="flex flex-wrap gap-2 border-t border-stone-300 pt-4">
        {canAccessAdmin(u) && <Link href="/admin" className="btn btn-outline btn-sm">Admin</Link>}
        <Link href="/" className="btn btn-ghost btn-sm">Public site</Link>
        <SignOutForm className="btn btn-ghost btn-sm" />
      </section>
    </div>
  );
}
