import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { JournalForm } from "@/components/app/JournalForm";

export const metadata = { title: "New journal entry" };

export default async function NewJournalPage() {
  const u = await requireTrackerPage("/app/journal/new");
  const { today } = await getTrackerContext(u.id);
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="font-display text-5xl">New entry</h1>
      <p className="text-sm text-stone-700">🔒 Private. Fill in whatever helps; everything is optional.</p>
      <JournalForm v={{}} today={today} />
    </div>
  );
}
