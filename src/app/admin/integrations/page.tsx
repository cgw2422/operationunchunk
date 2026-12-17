import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AdminHeader, Card, Flash } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { saveBeehiivAction, testBeehiivAction, checkBeehiivDraftsAction } from "../actions";
import { getBeehiiv, type BeehiivConfig } from "@/lib/integrations/beehiiv";

export const metadata = { title: "Integrations" };

const when = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleString() : null);

export default async function Integrations({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requirePermissionPage("integrations.manage");
  const { msg } = await searchParams;
  const [row, conn, lastDraft, lastSub] = await Promise.all([
    db.integrationSetting.findUnique({ where: { provider: "beehiiv" } }),
    getBeehiiv(),
    db.newsletterIssue.findFirst({ where: { beehiivSyncedAt: { not: null } }, orderBy: { beehiivSyncedAt: "desc" }, select: { beehiivSyncedAt: true } }),
    db.newsletterSignup.findFirst({ where: { status: "SYNCED" }, orderBy: { updatedAt: "desc" }, select: { updatedAt: true } }),
  ]);
  const cfg = (row?.config ?? {}) as Partial<BeehiivConfig>;
  const envKey = !!process.env.BEEHIIV_API_KEY?.trim();
  const envPub = process.env.BEEHIIV_PUBLICATION_ID?.trim() || "";
  const pubId = conn?.config.publicationId ?? cfg.publicationId ?? "";
  const badPub = envPub && !/^pub_[\w-]+$/.test(envPub);
  const status = !conn ? "not_configured" : row?.status ?? "untested";
  const drafts = cfg.capabilities?.createDrafts ?? "unknown";
  const lastSync = [cfg.lastSyncAt ? new Date(cfg.lastSyncAt) : null, lastDraft?.beehiivSyncedAt ?? null].filter(Boolean).sort((a, b) => b!.getTime() - a!.getTime())[0];
  const storage = process.env.STORAGE_DRIVER === "s3" ? "S3-compatible bucket (private)" : "Local disk";
  const cap = (s: "yes" | "no" | "unknown", label: string, note: string) => (
    <li className="flex gap-3 py-2">
      <span className="w-32 shrink-0 whitespace-nowrap"><Badge tone={s === "yes" ? "green" : s === "no" ? "red" : "stone"}>{s === "yes" ? "available" : s === "no" ? "not available" : "not checked"}</Badge></span>
      <span><strong>{label}</strong><br /><span className="text-stone-700">{note}</span></span>
    </li>
  );
  return (
    <div className="max-w-3xl space-y-6">
      <AdminHeader title="Integrations" description="API credentials stay on the server. They're never sent to the browser or shown again." />
      <Flash msg={msg} />
      <Card title="Beehiiv (email delivery)">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div><dt className="font-semibold">Connection status</dt><dd><Badge tone={status === "connected" ? "green" : status === "error" ? "red" : "stone"}>{status.replace("_", " ")}</Badge>{row?.lastCheckedAt && <span className="text-xs text-stone-700"> · tested {when(row.lastCheckedAt)}</span>}</dd></div>
          <div><dt className="font-semibold">Publication name</dt><dd>{cfg.publicationName ?? <span className="text-stone-700">Run “Test connection”</span>}</dd></div>
          <div><dt className="font-semibold">Publication ID</dt><dd className="font-mono text-xs">{pubId || "—"}</dd></div>
          <div><dt className="font-semibold">Last successful sync</dt><dd>{when(lastSync) ?? "Never"}{lastSub ? <span className="block text-xs text-stone-700">Latest subscriber sync {when(lastSub.updatedAt)}</span> : null}</dd></div>
          <div className="sm:col-span-2"><dt className="font-semibold">Credentials</dt><dd>{envKey ? "Railway environment variables (BEEHIIV_API_KEY" + (envPub ? ", BEEHIIV_PUBLICATION_ID" : "") + ")" : conn ? "Saved here (encrypted). Moving them to Railway variables is recommended." : "Not set. Add BEEHIIV_API_KEY and BEEHIIV_PUBLICATION_ID in Railway → Variables, then redeploy."}</dd></div>
        </dl>
        {badPub && <p className="mt-3 text-sm text-danger">BEEHIIV_PUBLICATION_ID doesn&apos;t look like a publication ID (pub_…). Check the Railway variable.</p>}
        {row?.lastError && <p className="mt-3 text-sm text-danger">Last error: {row.lastError}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <form action={testBeehiivAction}><SubmitButton className="btn btn-primary btn-sm" pendingLabel="Testing…" disabled={!conn}>Test Connection</SubmitButton></form>
          <form action={checkBeehiivDraftsAction}><SubmitButton className="btn btn-outline btn-sm" pendingLabel="Checking…" disabled={!conn}>Check draft support</SubmitButton></form>
        </div>
        <p className="hint mt-1">“Check draft support” creates a draft named “Unchunk HQ connection check”, confirms Beehiiv saved it as a draft, then deletes it. Nothing is sent.</p>

        <h3 className="mt-5 border-b-2 border-charcoal pb-1 font-heading text-lg font-extrabold">API capabilities</h3>
        <ul className="divide-y divide-stone-200 text-sm">
          {cap(status === "connected" ? "yes" : status === "error" ? "no" : "unknown", "Read publication", "Confirms the key and publication ID.")}
          {cap(lastSub ? "yes" : "unknown", "Add subscribers from OperationUnchunk.com", "Website signups go straight to Beehiiv. People who unsubscribed are never re-activated.")}
          {cap(status === "connected" ? "yes" : "unknown", "Check subscriber status", "Beehiiv is the source of truth. Statuses refresh on the Subscribers page and with the scheduled job.")}
          {cap(drafts === "supported" ? "yes" : drafts === "unsupported" ? "no" : "unknown", "Create newsletter drafts", drafts === "unsupported" ? `Beehiiv refused: ${cfg.capabilities?.createDraftsNote ?? "not available on this plan"}. Beehiiv lists post creation as beta and Enterprise-only. Use the newsletter's Manual export (Copy HTML) instead.` : `Beehiiv lists post creation as beta and Enterprise-only.${cfg.capabilities?.createDraftsCheckedAt ? ` Last checked ${when(cfg.capabilities.createDraftsCheckedAt)}.` : " Use “Check draft support” to verify your plan."}`)}
          {cap("no", "Edit an existing post", "Beehiiv's API has no update endpoint. “Update Beehiiv Draft” replaces the draft (after a warning) and never touches scheduled or sent posts.")}
          {cap(cfg.editorUrlTemplate ? "yes" : "unknown", "Open a draft in Beehiiv's editor", cfg.editorUrlTemplate ? "Set up. Each draft links straight to Beehiiv's editor." : "Beehiiv's API doesn't provide editor links. After your first draft, paste its address once from the issue page.")}
          {cap("no", "Send, schedule or publish", "Deliberately not used. You test, schedule and send in Beehiiv.")}
        </ul>

        {!envKey && (
          <details className="mt-5 border-t border-stone-200 pt-3">
            <summary className="cursor-pointer text-sm font-semibold">Alternative: store credentials here instead of Railway</summary>
            <form action={saveBeehiivAction} className="mt-3 space-y-3">
              <div className="field"><label className="label" htmlFor="bk">API key</label><input id="bk" name="apiKey" type="password" autoComplete="off" className="input" placeholder={row?.secretEnc ? "•••••••• saved — leave blank to keep" : "Paste your Beehiiv API key"} /><p className="hint">Stored encrypted. Railway variables are preferred and take priority.</p></div>
              <div className="field"><label className="label" htmlFor="bp">Publication ID</label><input id="bp" name="publicationId" required defaultValue={cfg.publicationId ?? ""} className="input font-mono" placeholder="pub_…" /></div>
              <SubmitButton className="btn btn-outline btn-sm">Save</SubmitButton>
              <input type="hidden" name="sendWelcomeEmail" value={(cfg.sendWelcomeEmail ?? true) ? "on" : ""} />
            </form>
          </details>
        )}
        <div className="mt-4 border-t border-stone-200 pt-3 text-sm text-stone-700">
          <p><strong>How it fits together:</strong> you design The Daily UnChunk here, save it to Beehiiv as a draft, then add ads, test and send in Beehiiv. OperationUnchunk.com stays the home of every article, log and the newsletter archive; links in the email point there, and drafts are hidden from Beehiiv&apos;s web feed.</p>
        </div>
      </Card>
      <Card title="Storage"><p className="text-sm">Media storage: <strong>{storage}</strong>. Private photos are never served from public URLs — they stream through the app after an ownership check.</p></Card>
    </div>
  );
}
