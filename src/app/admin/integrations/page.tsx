import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader, Card, Flash } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { saveBeehiivAction, testBeehiivAction } from "../actions";
import { isFeatureEnabled } from "@/lib/settings";

export const metadata = { title: "Integrations" };
export default async function Integrations({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requirePermissionPage("integrations.manage");
  const { msg } = await searchParams;
  const row = await db.integrationSetting.findUnique({ where: { provider: "beehiiv" } });
  const cfg = (row?.config ?? {}) as { publicationId?: string; sendWelcomeEmail?: boolean };
  const status = row?.status ?? "not_configured";
  const postFlag = await isFeatureEnabled("beehiiv_post_creation");
  const storage = process.env.STORAGE_DRIVER === "s3" ? "S3-compatible bucket (private)" : "Local disk";
  return (
    <div className="max-w-3xl space-y-6">
      <AdminHeader title="Integrations" description="Secrets are encrypted at rest and never shown again after saving." />
      <Flash msg={msg} />
      <Card title="Beehiiv (newsletter)">
        <p className="mb-3 text-sm">Status: <Badge tone={status === "connected" ? "green" : status === "error" ? "red" : "stone"}>{status.replace("_", " ")}</Badge>{row?.lastCheckedAt && <span className="text-xs text-stone-700"> · checked {row.lastCheckedAt.toLocaleString()}</span>}</p>
        {row?.lastError && <p className="mb-3 text-sm text-danger">Last error: {row.lastError}</p>}
        <form action={saveBeehiivAction} className="space-y-3">
          <div className="field"><label className="label" htmlFor="bk">API key</label><input id="bk" name="apiKey" type="password" autoComplete="off" className="input" placeholder={row?.secretEnc ? "•••••••• saved — leave blank to keep" : "Paste your Beehiiv API key"} /><p className="hint">Create one in Beehiiv → Settings → API. Stored encrypted.</p></div>
          <div className="field"><label className="label" htmlFor="bp">Publication ID</label><input id="bp" name="publicationId" required defaultValue={cfg.publicationId ?? ""} className="input font-mono" placeholder="pub_…" /></div>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="sendWelcomeEmail" defaultChecked={cfg.sendWelcomeEmail ?? true} className="mt-1" /> Ask Beehiiv to send its welcome email to new subscribers (the welcome email itself is configured in Beehiiv — see Newsletter → Welcome email).</label>
          <div className="flex gap-2"><SubmitButton className="btn btn-primary btn-sm">Save</SubmitButton></div>
        </form>
        <form action={testBeehiivAction} className="mt-3"><SubmitButton className="btn btn-outline btn-sm" pendingLabel="Testing…">Test connection</SubmitButton></form>
        <div className="mt-4 border-t border-stone-200 pt-3 text-sm text-stone-700">
          <p><strong>What this integration does:</strong> sends website signups to Beehiiv as subscriptions (with consent and UTM data). Beehiiv is the source of truth for who is subscribed and handles unsubscribes and delivery.</p>
          <p className="mt-2"><strong>Sending issues:</strong> the default workflow is manual — export the approved HTML and paste it into a Beehiiv post. Creating Beehiiv draft posts by API is only available on some Beehiiv plans; it&apos;s {postFlag ? "enabled" : "disabled"} via the <code>beehiiv_post_creation</code> feature flag. Nothing is ever marked as sent without your confirmation.</p>
        </div>
      </Card>
      <Card title="Storage"><p className="text-sm">Media storage: <strong>{storage}</strong>. Private photos are never served from public URLs — they stream through the app after an ownership check.</p></Card>
    </div>
  );
}
