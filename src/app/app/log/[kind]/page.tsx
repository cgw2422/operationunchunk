import { notFound } from "next/navigation";
import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { entryDefaults, isEntryKind } from "@/lib/tracking/entries";
import { ENTRY_TYPES } from "@/shared/tracking";
import { EntryForm } from "@/components/app/EntryForm";
import { unitLabels } from "@/lib/tracking/format";
import { isLocalDate } from "@/shared/dates";

export default async function LogPage({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { kind } = await params;
  const sp = await searchParams;
  if (!isEntryKind(kind)) notFound();
  const u = await requireTrackerPage();
  const ctx = await getTrackerContext(u.id);
  const def = ENTRY_TYPES[kind];
  let defaults: Record<string, string> = {};
  if (sp.id) {
    const d = await entryDefaults(u.id, kind, sp.id);
    if (!d) notFound();
    defaults = d;
  } else {
    for (const f of def.fields) if (sp[f.name]) defaults[f.name] = sp[f.name]!;
    if (sp.date && isLocalDate(sp.date)) defaults.date = sp.date;
    if (kind === "health" && !defaults.unit) defaults.unit = "mg/dL";
    if (kind === "journal" && !defaults.kind) defaults.kind = "DAILY";
  }
  const returnTo = sp.returnTo?.startsWith("/app") ? sp.returnTo : kind === "weight" ? "/app/weight" : `/app/e/${kind}`;
  return (
    <div className="mx-auto max-w-xl">
      <Link href={returnTo} className="text-sm font-semibold text-mission underline">← Back</Link>
      <h1 className="font-display mt-2 text-4xl">{sp.id ? `Edit ${def.label.toLowerCase()}` : `Log ${def.label.toLowerCase()}`}</h1>
      {["health", "mood", "faith", "journal", "measurements", "sleep"].includes(def.category) && (
        <p className="mt-1 text-sm text-stone-700">🔒 Private. Only you can see this unless you choose to publish part of it.</p>
      )}
      {kind === "health" && <p className="mt-1 text-xs text-stone-700">For your records only — this app doesn&apos;t diagnose or give medical advice. Talk to your doctor about readings or medication changes.</p>}
      <div className="panel mt-4 p-4 sm:p-5">
        <EntryForm def={def} defaults={defaults} id={sp.id} returnTo={returnTo} units={unitLabels(ctx.prefs)} today={ctx.today} />
      </div>
    </div>
  );
}
