"use client";
import { useActionState } from "react";
import { requestResetAction } from "./actions";
import { SubmitButton } from "@/components/ui/client";

export function ForgotForm() {
  const [state, action] = useActionState(requestResetAction, {});
  if (state.message) return <p role="status" className="rounded-md border-l-4 border-mission bg-mission-100 px-4 py-3 text-sm">{state.message}</p>;
  return (
    <form action={action} className="grid gap-4">
      <div className="field">
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" required className="input" aria-invalid={!!state.error} aria-describedby={state.error ? "forgot-error" : undefined} />
      </div>
      {state.error && <p id="forgot-error" role="alert" className="error-text">{state.error}</p>}
      <SubmitButton className="btn btn-primary w-full" pendingLabel="Sending…">Send reset link</SubmitButton>
    </form>
  );
}
