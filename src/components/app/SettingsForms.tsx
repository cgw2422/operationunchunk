"use client";
import { useActionState } from "react";
import { SubmitButton } from "@/components/ui/client";
import { Alert } from "@/components/ui";
import { savePreferencesAction, type FormState } from "@/app/app/actions";
import { changePasswordAction, confirmMfaAction, disableMfaAction, deleteAccountAction, type AcctState } from "@/app/app/settings/actions";
import { CATEGORIES } from "@/shared/tracking";

export interface PrefsDefaults {
  timezone: string; weightUnit: string; lengthUnit: string; volumeUnit: string; disabled: string[];
  mealCategories: string; waterPresets: string; showBmi: boolean; height: string;
}

export function PreferencesForm({ d, timezones }: { d: PrefsDefaults; timezones: string[] }) {
  const [st, act] = useActionState<FormState, FormData>(savePreferencesAction, {});
  const e = st.errors ?? {};
  return (
    <form action={act} className="space-y-4">
      {st.ok && <Alert tone="success">Preferences saved.</Alert>}
      {Object.values(e)[0] && <Alert tone="error">{Object.values(e)[0]}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="field"><label className="label" htmlFor="tz">Time zone</label>
          <select id="tz" name="timezone" defaultValue={d.timezone} className="input">{timezones.map((t) => <option key={t}>{t}</option>)}</select>
          <p className="hint">Your “day” starts at midnight here. Entries keep the date they were logged for.</p></div>
        <div className="field"><label className="label" htmlFor="wu">Weight unit</label><select id="wu" name="weightUnit" defaultValue={d.weightUnit} className="input"><option value="LB">Pounds (lb)</option><option value="KG">Kilograms (kg)</option></select></div>
        <div className="field"><label className="label" htmlFor="lu">Length unit</label><select id="lu" name="lengthUnit" defaultValue={d.lengthUnit} className="input"><option value="IN">Inches</option><option value="CM">Centimeters</option></select></div>
        <div className="field"><label className="label" htmlFor="vu">Volume unit</label><select id="vu" name="volumeUnit" defaultValue={d.volumeUnit} className="input"><option value="OZ">Fluid ounces</option><option value="ML">Milliliters</option></select></div>
        <div className="field"><label className="label" htmlFor="mc">Meal categories</label><input id="mc" name="mealCategories" defaultValue={d.mealCategories} className="input" /><p className="hint">Comma-separated.</p></div>
        <div className="field"><label className="label" htmlFor="wp">Water quick-add amounts</label><input id="wp" name="waterPresets" defaultValue={d.waterPresets} className="input" inputMode="decimal" /><p className="hint">Comma-separated, in your volume unit (saved after you pick the unit above).</p></div>
        <div className="field"><label className="label" htmlFor="ht">Height (optional)</label><input id="ht" name="height" defaultValue={d.height} className="input" inputMode="decimal" /><p className="hint">In your length unit (5′7″ = 67 in). Used to calculate BMI from your recorded weight.</p></div>
        <label className="flex items-center gap-2 self-end pb-3 text-sm font-semibold"><input type="checkbox" name="showBmi" defaultChecked={d.showBmi} /> Show BMI (off by default — it&apos;s one limited number)</label>
      </div>
      <fieldset>
        <legend className="label">Turn off tracking categories you don&apos;t want</legend>
        <p className="hint mb-2">Checked categories are hidden from menus and the dashboard. Existing entries are kept.</p>
        <div className="grid gap-1 sm:grid-cols-2">{CATEGORIES.map((c) => <label key={c.key} className="flex items-center gap-2 text-sm"><input type="checkbox" name="disabled" value={c.key} defaultChecked={d.disabled.includes(c.key)} /> {c.label}</label>)}</div>
      </fieldset>
      <SubmitButton className="btn btn-primary">Save preferences</SubmitButton>
    </form>
  );
}

function useAcct(fn: (s: AcctState, fd: FormData) => Promise<AcctState>) {
  return useActionState<AcctState, FormData>(fn, {});
}
function Msg({ s }: { s: AcctState }) {
  return <>{s.ok && <Alert tone="success">{s.ok}</Alert>}{s.error && <Alert tone="error">{s.error}</Alert>}</>;
}

export function PasswordForm() {
  const [s, act] = useAcct(changePasswordAction);
  return (
    <form action={act} className="space-y-3"><Msg s={s} />
      <div className="field"><label className="label" htmlFor="cp">Current password</label><input id="cp" name="current" type="password" autoComplete="current-password" required className="input" /></div>
      <div className="field"><label className="label" htmlFor="np">New password</label><input id="np" name="next" type="password" autoComplete="new-password" minLength={12} required className="input" /><p className="hint">At least 12 characters. A passphrase works well.</p></div>
      <div className="field"><label className="label" htmlFor="np2">Confirm new password</label><input id="np2" name="confirm" type="password" autoComplete="new-password" required className="input" /></div>
      <SubmitButton className="btn btn-outline">Change password</SubmitButton>
    </form>
  );
}

export function MfaConfirmForm() {
  const [s, act] = useAcct(confirmMfaAction);
  return (
    <form action={act} className="space-y-2"><Msg s={s} />
      <div className="field"><label className="label" htmlFor="mc6">6-digit code from your app</label><input id="mc6" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" required className="input max-w-40" /></div>
      <SubmitButton className="btn btn-primary btn-sm">Turn on</SubmitButton>
    </form>
  );
}

export function MfaDisableForm() {
  const [s, act] = useAcct(disableMfaAction);
  return (
    <form action={act} className="space-y-2"><Msg s={s} />
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="field"><label className="label" htmlFor="dp">Password</label><input id="dp" name="password" type="password" required className="input" autoComplete="current-password" /></div>
        <div className="field"><label className="label" htmlFor="dc">Current code</label><input id="dc" name="code" inputMode="numeric" pattern="\d{6}" required className="input" autoComplete="one-time-code" /></div>
      </div>
      <SubmitButton className="btn btn-outline btn-sm">Turn off two-step verification</SubmitButton>
    </form>
  );
}

export function DeleteAccountForm() {
  const [s, act] = useAcct(deleteAccountAction);
  return (
    <form action={act} className="space-y-2"><Msg s={s} />
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="field"><label className="label" htmlFor="xp">Password</label><input id="xp" name="password" type="password" required className="input" autoComplete="current-password" /></div>
        <div className="field"><label className="label" htmlFor="xc">Type DELETE</label><input id="xc" name="confirm" required className="input" autoComplete="off" /></div>
      </div>
      <SubmitButton className="btn btn-danger btn-sm">Permanently delete my account and data</SubmitButton>
    </form>
  );
}
