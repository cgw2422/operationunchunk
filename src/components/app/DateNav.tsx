import Link from "next/link";
import { addDays, formatLongDate } from "@/shared/dates";

export function DateNav({ date, today, base }: { date: string; today: string; base: string }) {
  const prev = addDays(date, -1), next = addDays(date, 1);
  return (
    <nav aria-label="Choose day" className="flex items-center justify-between gap-2 border-y-2 border-charcoal py-2">
      <Link href={`${base}?date=${prev}`} className="btn btn-ghost btn-sm" aria-label="Previous day">←</Link>
      <form action={base} className="flex items-center gap-2">
        <label className="sr-only" htmlFor="dn">Date</label>
        <span className="hidden font-heading font-extrabold sm:inline">{date === today ? "Today · " : ""}{formatLongDate(date)}</span>
        <input id="dn" type="date" name="date" defaultValue={date} max={today} className="input !min-h-9 !w-auto !py-1 sm:hidden" />
        <button className="btn btn-ghost btn-sm sm:hidden" type="submit">Go</button>
      </form>
      {date < today ? <Link href={`${base}?date=${next}`} className="btn btn-ghost btn-sm" aria-label="Next day">→</Link> : <span className="w-11" />}
    </nav>
  );
}
