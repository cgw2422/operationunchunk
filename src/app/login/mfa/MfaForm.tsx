"use client";
import { useActionState } from "react";
import { mfaAction } from "../actions";
import { SubmitButton } from "@/components/ui/client";

export function MfaForm({ next }: { next?: string }) {
  const [state, action] = useActionState(mfaAction, {});
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <div className="field">
        <label className="label" htmlFor="code">6-digit code</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required className="input text-center text-2xl tracking-[0.4em]" />
      </div>
      {state.error && <p role="alert" className="error-text">{state.error}</p>}
      <SubmitButton className="btn btn-primary w-full" pendingLabel="Checking…">Verify</SubmitButton>
    </form>
  );
}
