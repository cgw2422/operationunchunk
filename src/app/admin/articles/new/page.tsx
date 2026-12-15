import { requirePermissionPage } from "@/lib/auth/session";
import { AdminHeader } from "@/components/admin/ui";
import { newArticleAction } from "../actions";
import { SubmitButton } from "@/components/ui/client";

export const metadata = { title: "New article" };
const OPTIONS: [string, string, string][] = [
  ["ARTICLE", "Article", "General post: lessons, family life, health, announcements."],
  ["DEVOTIONAL", "Faith for the Journey", "Devotional with a KJV scripture."],
  ["RECIPE", "Recipe", "Ingredients, steps and nutrition per serving."],
  ["WEEKLY_DEBRIEF", "Weekly debrief", "Week in review."],
  ["MONTHLY_RECAP", "Monthly recap", "Month in review."],
  ["MISSION_LOG", "Mission log (manual)", "Usually created from Complete Today's Mission instead."],
];

export default async function NewArticle() {
  await requirePermissionPage("articles.manage");
  return (
    <div className="max-w-3xl">
      <AdminHeader title="New article" back={{ href: "/admin/articles", label: "Articles" }} />
      <form action={newArticleAction} className="space-y-3">
        <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="label mb-2">What are you writing?</legend>
          {OPTIONS.map(([v, l, d], i) => <label key={v} className="panel flex cursor-pointer gap-3 p-3 has-[:checked]:border-signal"><input type="radio" name="type" value={v} defaultChecked={i === 0} className="mt-1" /><span><span className="font-heading font-extrabold">{l}</span><span className="block text-sm text-stone-700">{d}</span></span></label>)}
        </fieldset>
        <SubmitButton className="btn btn-primary">Create draft</SubmitButton>
      </form>
    </div>
  );
}
