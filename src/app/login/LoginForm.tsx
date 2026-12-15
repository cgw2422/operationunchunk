"use client";
import { useActionState } from "react";
import { loginAction } from "./actions";
import { SubmitButton } from "@/components/ui/client";

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(loginAction, {});
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <div className="field">
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" required className="input" />
      </div>
      <div className="field">
        <label className="label" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="input" aria-invalid={!!state.error} aria-describedby={state.error ? "login-error" : undefined} />
      </div>
      {state.error && <p id="login-error" role="alert" className="error-text">{state.error}</p>}
      <SubmitButton className="btn btn-primary w-full" pendingLabel="Signing in…">Sign in</SubmitButton>
    </form>
  );
}
