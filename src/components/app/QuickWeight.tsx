"use client";
import { useActionState } from "react";
import { quickWeightAction, type FormState } from "@/app/app/actions";
import { SubmitButton } from "@/components/ui/client";

export function QuickWeight({ unit, today, hasToday }: { unit: string; today: string; hasToday: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(quickWeightAction, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="date" value={today} />
      <div className="field flex-1">
        <label className="label" htmlFor="qw">{hasToday ? "Another weigh-in" : "Today's weigh-in"}</label>
        <div className="flex items-center gap-2">
          <input id="qw" name="weight" type="number" inputMode="decimal" step="0.1" min="20" max="1500" required className="input max-w-[10rem]" aria-describedby="qw-msg" />
          <span className="text-sm font-bold">{unit}</span>
        </div>
      </div>
      <SubmitButton className="btn btn-green">Log weight</SubmitButton>
      <p id="qw-msg" role="status" className={`w-full text-sm ${state.errors ? "error-text" : "text-mission font-semibold"}`}>{state.errors ? Object.values(state.errors)[0] : state.message}</p>
    </form>
  );
}
