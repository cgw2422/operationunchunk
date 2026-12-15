"use client";
import { useActionState, useEffect, useState } from "react";
import { setupFounderAction } from "./actions";
import { SubmitButton } from "@/components/ui/client";

export function SetupForm() {
  const [state, action] = useActionState(setupFounderAction, {});
  const [tz, setTz] = useState("America/Chicago");
  useEffect(() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Chicago"), []);
  return (
    <form action={action} className="grid gap-4">
      <div className="field"><label className="label" htmlFor="token">Setup token</label><input id="token" name="token" type="password" required className="input" /><p className="hint">The SETUP_TOKEN value from your server environment.</p></div>
      <div className="field"><label className="label" htmlFor="name">Your name</label><input id="name" name="name" required className="input" autoComplete="name" /></div>
      <div className="field"><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" required className="input" autoComplete="email" /></div>
      <div className="field"><label className="label" htmlFor="password">Password</label><input id="password" name="password" type="password" minLength={12} required className="input" autoComplete="new-password" /><p className="hint">At least 12 characters. A passphrase works great.</p></div>
      <div className="field"><label className="label" htmlFor="confirm">Confirm password</label><input id="confirm" name="confirm" type="password" minLength={12} required className="input" autoComplete="new-password" /></div>
      <div className="field"><label className="label" htmlFor="timezone">Time zone</label><input id="timezone" name="timezone" value={tz} onChange={(e) => setTz(e.target.value)} className="input" /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="adult" className="h-5 w-5 accent-[#556B2F]" /> I am 18 or older.</label>
      {state.error && <p role="alert" className="error-text">{state.error}</p>}
      <SubmitButton className="btn btn-primary w-full" pendingLabel="Creating…">Create founder account</SubmitButton>
    </form>
  );
}
