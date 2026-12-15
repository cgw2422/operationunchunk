import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { APP_NAV_GROUPS } from "@/shared/app-nav";
import { canAccessAdmin } from "@/lib/auth/core";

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
              <li key={href}><Link href={href} className="panel block p-3 font-heading font-extrabold hover:border-charcoal">{label}</Link></li>
            ))}
          </ul>
        </section>
      ))}
      <section className="flex flex-wrap gap-2 border-t border-stone-300 pt-4">
        {canAccessAdmin(u) && <Link href="/admin" className="btn btn-outline btn-sm">Admin</Link>}
        <Link href="/" className="btn btn-ghost btn-sm">Public site</Link>
        <form action="/logout" method="post"><button className="btn btn-ghost btn-sm">Sign out</button></form>
      </section>
    </div>
  );
}
