import Link from "next/link";
import { requireTrackerPage } from "@/lib/auth/session";
import { getTrackerContext } from "@/lib/tracking/context";
import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";
import { mfaQrDataUrl } from "@/lib/auth/mfa";
import { VALID_TIMEZONES } from "@/shared/dates";
import { fromMl, fromCm, round } from "@/shared/units";
import { DASHBOARD_WIDGETS, DEFAULT_WIDGETS } from "@/shared/widgets";
import { saveWidgetsAction } from "../actions";
import { startMfaAction, signOutEverywhereAction } from "./actions";
import { PreferencesForm, PasswordForm, MfaConfirmForm, MfaDisableForm, DeleteAccountForm } from "@/components/app/SettingsForms";
import { SubmitButton } from "@/components/ui/client";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const u = await requireTrackerPage("/app/settings");
  const ctx = await getTrackerContext(u.id);
  const p = ctx.prefs;
  const rec = await db.user.findUniqueOrThrow({ where: { id: u.id }, select: { mfaEnabled: true, mfaSecretEnc: true, email: true } });
  const pendingSecret = !rec.mfaEnabled && rec.mfaSecretEnc ? decryptSecret(rec.mfaSecretEnc) : null;
  const qr = pendingSecret ? await mfaQrDataUrl(pendingSecret, rec.email) : null;
  const sessions = await db.session.count({ where: { userId: u.id, expiresAt: { gt: new Date() } } });
  const active = p.dashboardWidgets.length ? p.dashboardWidgets : DEFAULT_WIDGETS;
  const ordered = [...active.filter((k) => DASHBOARD_WIDGETS.some((w) => w.key === k)), ...DASHBOARD_WIDGETS.map((w) => w.key).filter((k) => !active.includes(k))];
  return (
    <div className="space-y-6">
      <h1 className="font-display text-5xl">Settings</h1>
      <nav aria-label="Settings sections" className="flex flex-wrap gap-2 text-sm font-semibold"><a href="#prefs" className="underline">Preferences</a><a href="#widgets" className="underline">Dashboard</a><a href="#security" className="underline">Security</a><a href="#data" className="underline">Your data</a><Link href="/app/operations" className="underline">Operation & goals</Link></nav>
      <section id="prefs" className="panel scroll-mt-20 p-4">
        <h2 className="mb-3 font-heading text-xl font-extrabold">Preferences</h2>
        <PreferencesForm timezones={VALID_TIMEZONES} d={{
          timezone: p.timezone, weightUnit: p.weightUnit, lengthUnit: p.lengthUnit, volumeUnit: p.volumeUnit, disabled: p.disabledCategories,
          mealCategories: p.mealCategories.join(", "), waterPresets: p.waterPresetsMl.map((m) => round(fromMl(m, p.volumeUnit), p.volumeUnit === "OZ" ? 0 : 0)).join(", "),
          showBmi: p.showBmi, height: p.heightCm == null ? "" : String(round(fromCm(Number(p.heightCm), p.lengthUnit), 1)),
        }} />
      </section>
      <section id="widgets" className="panel scroll-mt-20 p-4">
        <h2 className="font-heading text-xl font-extrabold">Dashboard widgets</h2>
        <p className="hint mb-3">Choose what shows on your dashboard. Use the order numbers to arrange them (lowest first).</p>
        <form action={saveWidgetsAction} className="space-y-2">
          {ordered.map((k, i) => { const w = DASHBOARD_WIDGETS.find((x) => x.key === k)!; return (
            <div key={k} className="flex items-center gap-3 border-b border-stone-200 py-1">
              <input id={`w-${k}`} type="checkbox" name="widgets" value={k} defaultChecked={active.includes(k)} />
              <label htmlFor={`w-${k}`} className="flex-1 text-sm font-semibold">{w.label}</label>
              <label className="sr-only" htmlFor={`o-${k}`}>Order for {w.label}</label>
              <input id={`o-${k}`} name={`order:${k}`} type="number" min={1} max={20} defaultValue={i + 1} className="input w-16 py-1" />
            </div>); })}
          <SubmitButton className="btn btn-primary btn-sm">Save dashboard</SubmitButton>
        </form>
      </section>
      <section id="security" className="panel scroll-mt-20 space-y-5 p-4">
        <h2 className="font-heading text-xl font-extrabold">Security</h2>
        <div><h3 className="font-heading font-extrabold">Password</h3><PasswordForm /></div>
        <div>
          <h3 className="font-heading font-extrabold">Two-step verification</h3>
          {rec.mfaEnabled ? (<><p className="mb-2 text-sm">✅ On. You&apos;ll enter a code from your authenticator app when you sign in.</p><MfaDisableForm /></>)
            : pendingSecret && qr ? (
              <div className="space-y-2 text-sm">
                <p>Scan this with an authenticator app (Google Authenticator, 1Password, Authy…), then enter the 6-digit code.</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr} alt="QR code for your authenticator app" width={180} height={180} className="border border-stone-300 bg-white p-1" />
                <p>Can&apos;t scan? Enter this key: <code className="break-all bg-bone px-1">{pendingSecret}</code></p>
                <MfaConfirmForm />
              </div>
            ) : (<form action={startMfaAction}><p className="mb-2 text-sm">Strongly recommended for the founder account.</p><SubmitButton className="btn btn-outline btn-sm">Set up two-step verification</SubmitButton></form>)}
        </div>
        <div><h3 className="font-heading font-extrabold">Signed-in devices</h3><p className="text-sm">{sessions} active session{sessions === 1 ? "" : "s"}.</p>
          <form action={signOutEverywhereAction}><SubmitButton className="btn btn-ghost btn-sm">Sign out everywhere</SubmitButton></form></div>
      </section>
      <section id="data" className="panel scroll-mt-20 space-y-4 p-4">
        <h2 className="font-heading text-xl font-extrabold">Your data</h2>
        <p className="text-sm">Your tracking data is private to your account. Nothing becomes public unless you approve it through Complete Today&apos;s Mission, the <Link href="/app/share" className="underline">Public dashboard</Link> page, or by making a specific photo public.</p>
        <a href="/api/account/export" className="btn btn-outline btn-sm" download>Download all my data (JSON)</a>
        <details><summary className="cursor-pointer text-sm font-semibold text-danger">Delete account…</summary><div className="mt-2 space-y-2"><p className="text-sm">This permanently removes your account, tracking entries, photos and files. It can&apos;t be undone. Download your data first.</p><DeleteAccountForm /></div></details>
      </section>
    </div>
  );
}
