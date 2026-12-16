import Link from "next/link";
import { requirePermissionPage } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";
import { db } from "@/lib/db";
import { AdminHeader, Card, Flash } from "@/components/admin/ui";
import { Badge } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { PLATFORM_NAME } from "@/components/site/cards";
import { TikTokUrlForm } from "@/components/admin/TikTokUrlForm";
import { NEWEST_FIRST, toPublicVideo } from "@/lib/public/videos";
import { tiktokState, TIKTOK_SCOPES } from "@/lib/integrations/tiktok";
import { autoSyncAction, connectTikTokAction, disconnectTikTokAction, syncTikTokAction, toggleVideoAction } from "./actions";

export const metadata = { title: "Videos" };
const fmt = (d?: string | Date | null) => (d ? new Date(d).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Chicago" }) : "never");

function Toggle({ id, field, on, onLabel, offLabel }: { id: string; field: string; on: boolean; onLabel: string; offLabel: string }) {
  return (
    <form action={toggleVideoAction}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="field" value={field} /><input type="hidden" name="value" value={on ? "0" : "1"} />
      <SubmitButton className="btn btn-outline btn-sm" pendingLabel="…">{on ? onLabel : offLabel}</SubmitButton>
    </form>
  );
}

export default async function VideosAdmin({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const u = await requirePermissionPage("articles.manage");
  const { msg } = await searchParams;
  const manage = can(u, "integrations.manage");
  const [vids, tt] = await Promise.all([db.video.findMany({ orderBy: NEWEST_FIRST }), tiktokState()]);
  const last = tt.config.lastSyncResult;
  const statusBadge = !tt.appConfigured ? <Badge>not set up</Badge> : tt.connected && tt.status === "connected" ? <Badge tone="green">connected</Badge> : tt.status === "reconnect" ? <Badge tone="red">reconnect needed</Badge> : <Badge>not connected</Badge>;
  return (
    <div>
      <AdminHeader title="Videos" description="Your video gallery on the homepage, the Videos page and in articles. Newest first; TikTok's player only loads when a visitor taps a video." actions={<Link href="/admin/videos/new" className="btn btn-outline btn-sm">Add other video</Link>} />
      <Flash msg={msg} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="TikTok sync" id="tiktok" actions={statusBadge}>
          {!tt.appConfigured ? (
            <div className="space-y-3 text-sm">
              <p>Automatic import uses TikTok&apos;s official <strong>Display API</strong>. It needs a TikTok developer app that only you can create (it&apos;s tied to your TikTok login). Until then, add videos by URL below. Nothing here pretends to sync.</p>
              <ol className="list-decimal space-y-1.5 pl-5">
                <li>Sign in at <strong>developers.tiktok.com</strong> and create an app (Manage apps → Connect an app).</li>
                <li>Add the products <strong>Login Kit</strong> and <strong>Display API</strong>, with scopes <code>{TIKTOK_SCOPES}</code>.</li>
                <li>In Login Kit, register this redirect URI exactly:<br /><code className="mt-1 inline-block break-all bg-stone-100 px-1.5 py-0.5">{tt.redirectUri}</code></li>
                <li>Use <strong>Sandbox</strong> mode and add your own TikTok account as a target user. (TikTok&apos;s app review can refuse apps for personal use, so sandbox is the realistic path. It works with your own account.)</li>
                <li>In Railway, add the variables <code>TIKTOK_CLIENT_KEY</code> and <code>TIKTOK_CLIENT_SECRET</code> from the app&apos;s page, redeploy, then come back here and click Connect.</li>
              </ol>
            </div>
          ) : (
            <div className="space-y-4 text-sm">
              {tt.connected ? <p>Connected as <strong>{tt.config.displayName || "your TikTok account"}</strong>. Access is read-only ({tt.config.scope || TIKTOK_SCOPES}).</p> : <p>The TikTok app is configured. Connect your TikTok account to import your public videos.</p>}
              {tt.status === "reconnect" && <p className="text-red-700" role="alert">TikTok access expired or was revoked{tt.lastError ? `: ${tt.lastError}` : ""}. Click Connect TikTok to sign in again.</p>}
              <div className="flex flex-wrap gap-2">
                {manage && (!tt.connected || tt.status === "reconnect") && <form action={connectTikTokAction}><SubmitButton className="btn btn-primary btn-sm" pendingLabel="Opening TikTok…">Connect TikTok</SubmitButton></form>}
                {tt.connected && tt.status === "connected" && <form action={syncTikTokAction}><SubmitButton className="btn btn-primary btn-sm" pendingLabel="Syncing…">Sync TikTok Videos</SubmitButton></form>}
                {manage && tt.connected && <form action={disconnectTikTokAction}><SubmitButton className="btn btn-outline btn-sm" pendingLabel="…">Disconnect</SubmitButton></form>}
              </div>
              {tt.connected && (
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                  <dt className="font-semibold">Last sync</dt><dd>{fmt(tt.config.lastSyncAt)}{last && <> · {last.ok ? `${last.created} new, ${last.updated} updated` : <span className="text-red-700">failed: {last.message}</span>}</>}</dd>
                  <dt className="font-semibold">Automatic sync</dt>
                  <dd className="flex flex-wrap items-center gap-2">{tt.config.autoSync ? "On (about every 6 hours)" : "Off"}
                    {manage && <form action={autoSyncAction}><input type="hidden" name="on" value={tt.config.autoSync ? "0" : "1"} /><SubmitButton className="btn btn-outline btn-sm" pendingLabel="…">{tt.config.autoSync ? "Turn off" : "Turn on"}</SubmitButton></form>}
                  </dd>
                </dl>
              )}
              <p className="hint">Sync imports titles, descriptions, dates, links and covers. TikTok&apos;s cover links expire after a few hours, so covers are copied into your media library. Titles you edit and thumbnails you upload are never overwritten, and hidden videos stay hidden.</p>
            </div>
          )}
        </Card>
        <Card title="Add a TikTok video by URL"><TikTokUrlForm /></Card>
      </div>

      <h2 className="mb-3 mt-8 font-heading text-xl font-extrabold">Library <span className="text-sm font-bold text-charcoal/60">({vids.length} · newest first)</span></h2>
      {vids.length === 0 ? <p className="panel p-5 text-sm">No videos yet. Sync from TikTok or add one by URL.</p> : (
        <ul className="space-y-3" aria-label="Videos">
          {vids.map((row) => {
            const v = toPublicVideo(row);
            const thumb = v.thumbSrc ?? v.remoteThumb;
            return (
              <li key={row.id} className="panel flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="aspect-[9/16] w-14 shrink-0 overflow-hidden rounded bg-charcoal">
                    {thumb ? <img src={thumb} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center font-display text-xs text-signal">OU</span>}
                  </div>
                  <div className="min-w-0">
                    <Link className="font-semibold hover:underline" href={`/admin/videos/${row.id}`}>{row.title}</Link>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-charcoal/75">
                      <span>{PLATFORM_NAME[row.platform]}</span><span aria-hidden>·</span><span>{v.date ?? "no date"}</span><span aria-hidden>·</span><span>{row.source === "tiktok_api" ? "synced" : "added by hand"}</span>
                      {row.titleEdited && row.source === "tiktok_api" && <Badge>title edited</Badge>}
                      {row.customThumbnail && <Badge>custom thumbnail</Badge>}
                      {!row.isPublished && <Badge tone="red">hidden</Badge>}
                      {row.featured && <Badge tone="orange">featured</Badge>}
                      {!row.showOnHomepage && <Badge>not on homepage</Badge>}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Toggle id={row.id} field="featured" on={row.featured} onLabel="Unfeature" offLabel="Feature" />
                  <Toggle id={row.id} field="isPublished" on={row.isPublished} onLabel="Hide" offLabel="Show" />
                  <Toggle id={row.id} field="showOnHomepage" on={row.showOnHomepage} onLabel="Off homepage" offLabel="On homepage" />
                  <Link href={`/admin/videos/${row.id}`} className="btn btn-outline btn-sm">Edit</Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
