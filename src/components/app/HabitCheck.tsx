import { toggleHabitAction } from "@/app/app/actions";

export function HabitCheck({ id, name, done, date }: { id: string; name: string; done: boolean; date: string }) {
  return (
    <form action={toggleHabitAction}>
      <input type="hidden" name="habitId" value={id} />
      <input type="hidden" name="date" value={date} />
      <button type="submit" aria-pressed={done} className={`flex min-h-11 w-full items-center gap-3 rounded-[3px] border-2 px-3 py-2 text-left text-sm font-semibold ${done ? "border-mission bg-mission-100" : "border-stone-200 bg-bone"}`}>
        <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] border-2 ${done ? "border-mission bg-mission text-white" : "border-stone"}`}>{done ? "✓" : ""}</span>
        {name}
      </button>
    </form>
  );
}
