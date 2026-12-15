import Link from "next/link";
import { deleteEntryAction } from "@/app/app/actions";
import { ConfirmButton } from "@/components/ui/client";

export function EntryList({ kind, items, returnTo }: { kind: string; items: { id: string; title: string; detail?: string; when: string }[]; returnTo?: string }) {
  return (
    <ul className="divide-y divide-stone-200 border-y border-stone-200 bg-[#fffdf8]">
      {items.map((i) => (
        <li key={i.id} className="flex items-start gap-3 px-3 py-3">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{i.title}</p>
            {i.detail && <p className="mt-0.5 line-clamp-2 text-sm text-stone-700">{i.detail}</p>}
            <p className="mt-0.5 text-xs text-stone-700">{i.when}</p>
          </div>
          <div className="flex shrink-0 gap-1">
            <Link href={`/app/log/${kind}?id=${i.id}${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`} className="btn btn-ghost btn-sm">Edit</Link>
            <form action={deleteEntryAction}>
              <input type="hidden" name="kind" value={kind} />
              <input type="hidden" name="id" value={i.id} />
              <ConfirmButton className="btn btn-ghost btn-sm text-danger" message="Delete this entry? This can't be undone.">Delete</ConfirmButton>
            </form>
          </div>
        </li>
      ))}
    </ul>
  );
}
