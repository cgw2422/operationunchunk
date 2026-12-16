// Beehiiv API v2 integration. Beehiiv is the email delivery platform; OperationUnchunk.com stays the
// website, CMS, newsletter designer and public archive.
//
// Endpoints used, checked against Beehiiv's official API definition (the @beehiiv/sdk package, v0.1.9,
// generated from developers.beehiiv.com):
//   GET    /publications/:pub                         publication name
//   GET    /publications/:pub/posts?limit=1           read access to posts
//   POST   /publications/:pub/posts                   create post. "Currently in beta … available only to
//                                                      Enterprise users." status "draft" = not scheduled;
//                                                      "A draft post cannot be scheduled."
//   GET    /publications/:pub/posts/:post             post status (draft | confirmed | archived)
//   DELETE /publications/:pub/posts/:post             "Posts in the draft status will be permanently
//                                                      deleted"; confirmed posts are archived instead.
//   POST   /publications/:pub/subscriptions           add a subscriber
//   GET    /publications/:pub/subscriptions/by_email/:email   subscription status
// Not offered by the API: updating an existing post, and an editor URL for a post (a post only has
// its public web_url). Both are handled explicitly below instead of guessed.
import { db } from "../db";
import { decryptSecret, encryptSecret } from "../crypto";

export type Capability = "unknown" | "supported" | "unsupported";
export interface BeehiivConfig {
  publicationId: string;
  sendWelcomeEmail: boolean;
  publicationName?: string | null;
  /** Editor address learned from a draft the founder opened, with {uuid} where the post's ID goes. */
  editorUrlTemplate?: string | null;
  lastSyncAt?: string | null;
  capabilities?: { createDrafts?: Capability; createDraftsCheckedAt?: string | null; createDraftsNote?: string | null };
}
export interface BeehiivConnection { apiKey: string; config: BeehiivConfig; status: string; source: "env" | "admin" }

export class ProviderError extends Error {
  constructor(message: string, public status?: number, public detail?: unknown) {
    super(message);
  }
}

/** Credentials come from Railway environment variables (BEEHIIV_API_KEY, BEEHIIV_PUBLICATION_ID).
 *  A key saved in Admin → Integrations (encrypted) is only used when the variables aren't set. */
export async function getBeehiiv(): Promise<BeehiivConnection | null> {
  const row = await db.integrationSetting.findUnique({ where: { provider: "beehiiv" } });
  const cfg = (row?.config ?? {}) as Partial<BeehiivConfig>;
  const envKey = process.env.BEEHIIV_API_KEY?.trim();
  const envPub = process.env.BEEHIIV_PUBLICATION_ID?.trim();
  const publicationId = envPub || cfg.publicationId;
  if (!publicationId) return null;
  let apiKey = envKey;
  if (!apiKey && row?.secretEnc) {
    try { apiKey = decryptSecret(row.secretEnc); } catch { return null; }
  }
  if (!apiKey) return null;
  return {
    apiKey,
    config: { ...cfg, publicationId, sendWelcomeEmail: cfg.sendWelcomeEmail ?? true },
    status: row?.status ?? "untested",
    source: envKey ? "env" : "admin",
  };
}

async function updateConfig(patch: Partial<BeehiivConfig>, row: { status?: string; lastError?: string | null; lastCheckedAt?: Date } = {}) {
  const existing = await db.integrationSetting.findUnique({ where: { provider: "beehiiv" } });
  const config = { ...((existing?.config ?? {}) as object), ...patch };
  await db.integrationSetting.upsert({
    where: { provider: "beehiiv" },
    create: { provider: "beehiiv", config: config as never, status: row.status ?? "untested", lastError: row.lastError ?? null, lastCheckedAt: row.lastCheckedAt },
    update: { config: config as never, ...row },
  });
}
const markSynced = () => updateConfig({ lastSyncAt: new Date().toISOString() });

export async function saveBeehiivSettings(input: { apiKey?: string; publicationId: string; sendWelcomeEmail: boolean }) {
  const existing = await db.integrationSetting.findUnique({ where: { provider: "beehiiv" } });
  const prev = (existing?.config ?? {}) as Partial<BeehiivConfig>;
  const changedPub = !!input.publicationId.trim() && input.publicationId.trim() !== prev.publicationId;
  const config: BeehiivConfig = {
    ...prev,
    publicationId: input.publicationId.trim(),
    sendWelcomeEmail: input.sendWelcomeEmail,
    ...(changedPub ? { publicationName: null, capabilities: {} } : {}),
  };
  await db.integrationSetting.upsert({
    where: { provider: "beehiiv" },
    create: { provider: "beehiiv", config: config as never, secretEnc: input.apiKey ? encryptSecret(input.apiKey.trim()) : null, status: "untested" },
    update: { config: config as never, ...(input.apiKey ? { secretEnc: encryptSecret(input.apiKey.trim()) } : {}), status: "untested", lastError: null },
  });
}

/** Remembers the editor address of one draft so "Open in Beehiiv" can link straight to others. */
export async function saveEditorUrlTemplate(template: string | null) {
  await updateConfig({ editorUrlTemplate: template });
}

async function call<T>(apiKey: string, path: string, init: RequestInit = {}): Promise<T> {
  const base = process.env.BEEHIIV_API_BASE || "https://api.beehiiv.com/v2";
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", Accept: "application/json", ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    });
  } catch (e) {
    throw new ProviderError(`Could not reach Beehiiv: ${(e as Error).message}`);
  }
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    const msg = (body as { errors?: { message?: string }[]; message?: string })?.errors?.[0]?.message ?? (body as { message?: string })?.message ?? `HTTP ${res.status}`;
    throw new ProviderError(`Beehiiv: ${msg}`, res.status, body);
  }
  return body as T;
}
const pubPath = (b: BeehiivConnection) => `/publications/${encodeURIComponent(b.config.publicationId)}`;
async function need() {
  const b = await getBeehiiv();
  if (!b) throw new ProviderError("Beehiiv isn't set up. Add BEEHIIV_API_KEY and BEEHIIV_PUBLICATION_ID in Railway.");
  return b;
}

// ── Subscribers ──
export async function beehiivSubscribe(email: string, opts: { utmSource?: string | null; utmMedium?: string | null; utmCampaign?: string | null; referringSite?: string }) {
  const b = await need();
  const r = await call<{ data?: { id?: string; status?: string } }>(b.apiKey, `${pubPath(b)}/subscriptions`, {
    method: "POST",
    body: JSON.stringify({
      email,
      // Never re-activate someone who unsubscribed: Beehiiv's unsubscribe always wins.
      reactivate_existing: false,
      send_welcome_email: b.config.sendWelcomeEmail,
      utm_source: opts.utmSource || "website",
      utm_medium: opts.utmMedium || undefined,
      utm_campaign: opts.utmCampaign || undefined,
      referring_site: opts.referringSite,
    }),
  });
  await markSynced();
  return { id: r?.data?.id ?? null, status: r?.data?.status ?? null };
}

/** Beehiiv's current status for a subscriber ("active", "inactive" after an unsubscribe, …), or "not_found". */
export async function beehiivSubscriptionStatus(email: string): Promise<string> {
  const b = await need();
  try {
    const r = await call<{ data?: { status?: string } }>(b.apiKey, `${pubPath(b)}/subscriptions/by_email/${encodeURIComponent(email)}`);
    return r?.data?.status ?? "unknown";
  } catch (e) {
    if (e instanceof ProviderError && e.status === 404) return "not_found";
    throw e;
  }
}

// ── Connection ──
export async function testBeehiiv() {
  const b = await need();
  try {
    const r = await call<{ data?: { name?: string } }>(b.apiKey, pubPath(b));
    let canReadPosts = true;
    try { await call(b.apiKey, `${pubPath(b)}/posts?limit=1`); } catch { canReadPosts = false; }
    const name = r?.data?.name ?? null;
    await updateConfig({ publicationName: name, lastSyncAt: new Date().toISOString() }, { status: "connected", lastCheckedAt: new Date(), lastError: null });
    return { name: name ?? "(unnamed publication)", canReadPosts };
  } catch (e) {
    await updateConfig({}, { status: "error", lastCheckedAt: new Date(), lastError: (e as Error).message.slice(0, 500) });
    throw e;
  }
}

export async function beehiivPublicationStats() {
  const b = await getBeehiiv();
  if (!b || b.status !== "connected") return null;
  try {
    const r = await call<{ data?: { stats?: Record<string, number> } }>(b.apiKey, `${pubPath(b)}?expand[]=stats`);
    return r?.data?.stats ?? null;
  } catch {
    return null;
  }
}

// ── Posts (drafts only) ──
export interface DraftInput {
  title: string;
  subtitle?: string | null;
  subject: string;
  previewText?: string | null;
  /** One HTML block per newsletter section, so ads can go between sections in Beehiiv's editor. */
  sections: string[];
  thumbnailUrl?: string | null;
  /** "View online" link: the issue on OperationUnchunk.com. */
  liveUrl?: string | null;
}

/** Exact request body for a new post. Always a draft, never scheduled, hidden from Beehiiv's web feed. */
export function draftPostBody(input: DraftInput) {
  return {
    title: input.title.slice(0, 250),
    ...(input.subtitle ? { subtitle: input.subtitle.slice(0, 250) } : {}),
    status: "draft" as const,
    blocks: input.sections.map((html) => ({ type: "html" as const, html })),
    ...(input.thumbnailUrl ? { thumbnail_image_url: input.thumbnailUrl } : {}),
    email_settings: {
      email_subject_line: input.subject,
      ...(input.previewText ? { email_preview_text: input.previewText } : {}),
      // The design already has its own masthead and title.
      display_title_in_email: false,
      display_subtitle_in_email: false,
      display_byline_in_email: false,
      ...(input.liveUrl ? { custom_live_url: input.liveUrl } : {}),
    },
    // Content lives on OperationUnchunk.com; keep the post off Beehiiv's website feed.
    web_settings: { hide_from_feed: true },
  };
}

export interface BeehiivPost { id: string; status: string; title?: string; web_url?: string }

export async function beehiivGetPost(postId: string): Promise<BeehiivPost | null> {
  const b = await need();
  try {
    const r = await call<{ data?: BeehiivPost }>(b.apiKey, `${pubPath(b)}/posts/${encodeURIComponent(postId)}`);
    return r?.data ?? null;
  } catch (e) {
    if (e instanceof ProviderError && e.status === 404) return null;
    throw e;
  }
}

/** Creates a draft post and reads it back to prove it is a draft. Plan-restricted by Beehiiv. */
export async function beehiivCreateDraftPost(input: DraftInput): Promise<{ id: string; status: string }> {
  const b = await need();
  const body = draftPostBody(input);
  if (body.status !== "draft" || "scheduled_at" in body) throw new ProviderError("Refusing to create anything but an unscheduled draft.");
  let id: string | undefined;
  try {
    const r = await call<{ data?: { id?: string } }>(b.apiKey, `${pubPath(b)}/posts`, { method: "POST", body: JSON.stringify(body) });
    id = r?.data?.id;
  } catch (e) {
    if (e instanceof ProviderError && (e.status === 403 || e.status === 401 || e.status === 404)) {
      await updateConfig({ capabilities: { ...(b.config.capabilities ?? {}), createDrafts: "unsupported", createDraftsCheckedAt: new Date().toISOString(), createDraftsNote: e.message.slice(0, 200) } });
      throw new ProviderError(`${e.message} Beehiiv only allows creating posts through its API on plans that include it (currently Enterprise, in beta).`, e.status, e.detail);
    }
    throw e;
  }
  if (!id) throw new ProviderError("Beehiiv didn't return a post ID.");
  // Creation can be processed asynchronously; read it back to confirm the status.
  const post = await beehiivGetPost(id).catch(() => null);
  const status = post?.status ?? "draft";
  await updateConfig({ lastSyncAt: new Date().toISOString(), capabilities: { ...(b.config.capabilities ?? {}), createDrafts: "supported", createDraftsCheckedAt: new Date().toISOString(), createDraftsNote: null } });
  return { id, status };
}

/** Deletes a post only after Beehiiv confirms it is still a draft (drafts are deleted; never touches a scheduled or sent post). */
export async function beehiivDeleteDraft(postId: string): Promise<"deleted" | "gone"> {
  const b = await need();
  const post = await beehiivGetPost(postId);
  if (!post) return "gone";
  if (post.status !== "draft") throw new ProviderError(`That Beehiiv post is ${post.status === "confirmed" ? "scheduled or sent" : post.status}, so it was left alone.`);
  await call(b.apiKey, `${pubPath(b)}/posts/${encodeURIComponent(postId)}`, { method: "DELETE" });
  return "deleted";
}

/** Proves draft creation works on this plan: creates a clearly-labelled draft, confirms it, deletes it. */
export async function checkDraftSupport() {
  const r = await beehiivCreateDraftPost({ title: "Unchunk HQ connection check (safe to delete)", subject: "Connection check — not for sending", sections: ["<p>This draft was created by Unchunk HQ to confirm draft creation works. It is deleted automatically.</p>"] });
  let cleanup: string;
  try { cleanup = (await beehiivDeleteDraft(r.id)) === "deleted" ? "The test draft was deleted." : "The test draft is already gone."; }
  catch (e) { cleanup = `The test draft couldn't be deleted (${(e as Error).message}); delete “Unchunk HQ connection check” in Beehiiv.`; }
  return { status: r.status, cleanup };
}

// ── Editor links ──
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
export function postUuid(postId: string) { return UUID.exec(postId)?.[0]?.toLowerCase() ?? null; }

/** Turns the address of a draft open in Beehiiv into a reusable template (only beehiiv.com, https). */
export function learnEditorTemplate(pastedUrl: string, postId: string): { template: string; url: string } | null {
  let u: URL;
  try { u = new URL(pastedUrl.trim()); } catch { return null; }
  if (u.protocol !== "https:" || !(u.hostname === "beehiiv.com" || u.hostname.endsWith(".beehiiv.com"))) return null;
  const uuid = postUuid(postId);
  if (!uuid || !u.href.toLowerCase().includes(uuid)) return null;
  const href = u.origin + u.pathname;
  return { template: href.replace(new RegExp(uuid, "i"), "{uuid}"), url: href };
}

export function editorUrlFor(template: string | null | undefined, postId: string | null | undefined) {
  if (!template || !postId) return null;
  const uuid = postUuid(postId);
  return uuid && template.includes("{uuid}") ? template.replace("{uuid}", uuid) : null;
}
