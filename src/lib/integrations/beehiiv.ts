// Beehiiv API v2 integration.
// Verified against the official API reference (developers.beehiiv.com) via search on 2026-12-15:
//   * Base URL https://api.beehiiv.com/v2, Bearer API key.
//   * POST /publications/:publicationId/subscriptions  { email, reactivate_existing, send_welcome_email,
//     utm_source, utm_medium, utm_campaign, referring_site }
//   * POST /publications/:publicationId/posts exists but is PLAN-RESTRICTED (reference: Pro/Enterprise;
//     some sources say Max/Enterprise) and asynchronous (201 may precede processing).
// Everything else here (publication stats expansion, listing posts) must be confirmed with
// "Test connection" in Admin → Integrations before it is shown as operational.
import { db } from "../db";
import { decryptSecret, encryptSecret } from "../crypto";

export interface BeehiivConfig {
  publicationId: string;
  sendWelcomeEmail: boolean;
  postCreationVerified: boolean;
}

export class ProviderError extends Error {
  constructor(message: string, public status?: number, public detail?: unknown) {
    super(message);
  }
}

export async function getBeehiiv(): Promise<{ apiKey: string; config: BeehiivConfig; status: string } | null> {
  const row = await db.integrationSetting.findUnique({ where: { provider: "beehiiv" } });
  if (!row?.secretEnc) return null;
  const cfg = row.config as Partial<BeehiivConfig>;
  if (!cfg.publicationId) return null;
  try {
    return {
      apiKey: decryptSecret(row.secretEnc),
      config: { publicationId: cfg.publicationId, sendWelcomeEmail: !!cfg.sendWelcomeEmail, postCreationVerified: !!cfg.postCreationVerified },
      status: row.status,
    };
  } catch {
    return null;
  }
}

export async function saveBeehiivSettings(input: { apiKey?: string; publicationId: string; sendWelcomeEmail: boolean }) {
  const existing = await db.integrationSetting.findUnique({ where: { provider: "beehiiv" } });
  const prev = (existing?.config ?? {}) as Partial<BeehiivConfig>;
  const config: BeehiivConfig = { publicationId: input.publicationId.trim(), sendWelcomeEmail: input.sendWelcomeEmail, postCreationVerified: !!prev.postCreationVerified };
  await db.integrationSetting.upsert({
    where: { provider: "beehiiv" },
    create: { provider: "beehiiv", config: config as never, secretEnc: input.apiKey ? encryptSecret(input.apiKey.trim()) : null, status: "untested" },
    update: { config: config as never, ...(input.apiKey ? { secretEnc: encryptSecret(input.apiKey.trim()) } : {}), status: "untested", lastError: null },
  });
}

async function call<T>(apiKey: string, path: string, init: RequestInit = {}): Promise<T> {
  const base = process.env.BEEHIIV_API_BASE || "https://api.beehiiv.com/v2";
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", Accept: "application/json", ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(15000),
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

export async function beehiivSubscribe(email: string, opts: { utmSource?: string | null; utmMedium?: string | null; utmCampaign?: string | null; referringSite?: string }) {
  const b = await getBeehiiv();
  if (!b) throw new ProviderError("Beehiiv is not configured.");
  const r = await call<{ data?: { id?: string; status?: string } }>(b.apiKey, `/publications/${encodeURIComponent(b.config.publicationId)}/subscriptions`, {
    method: "POST",
    body: JSON.stringify({
      email,
      reactivate_existing: false,
      send_welcome_email: b.config.sendWelcomeEmail,
      utm_source: opts.utmSource || "website",
      utm_medium: opts.utmMedium || undefined,
      utm_campaign: opts.utmCampaign || undefined,
      referring_site: opts.referringSite,
    }),
  });
  return { id: r?.data?.id ?? null, status: r?.data?.status ?? null };
}

export async function testBeehiiv() {
  const b = await getBeehiiv();
  if (!b) throw new ProviderError("Save an API key and publication ID first.");
  try {
    const r = await call<{ data?: { name?: string; stats?: Record<string, unknown> } }>(b.apiKey, `/publications/${encodeURIComponent(b.config.publicationId)}?expand[]=stats`);
    await db.integrationSetting.update({ where: { provider: "beehiiv" }, data: { status: "connected", lastCheckedAt: new Date(), lastError: null } });
    return { name: r?.data?.name ?? "(unnamed publication)", stats: r?.data?.stats ?? null };
  } catch (e) {
    await db.integrationSetting.update({ where: { provider: "beehiiv" }, data: { status: "error", lastCheckedAt: new Date(), lastError: (e as Error).message.slice(0, 500) } });
    throw e;
  }
}

export async function beehiivPublicationStats() {
  const b = await getBeehiiv();
  if (!b || b.status !== "connected") return null;
  try {
    const r = await call<{ data?: { stats?: Record<string, number> } }>(b.apiKey, `/publications/${encodeURIComponent(b.config.publicationId)}?expand[]=stats`);
    return r?.data?.stats ?? null;
  } catch {
    return null;
  }
}

export async function beehiivListPosts(limit = 20) {
  const b = await getBeehiiv();
  if (!b || b.status !== "connected") return null;
  try {
    const r = await call<{ data?: unknown[] }>(b.apiKey, `/publications/${encodeURIComponent(b.config.publicationId)}/posts?expand[]=stats&limit=${limit}&order_by=publish_date&direction=desc`);
    return (r?.data ?? []) as Record<string, unknown>[];
  } catch {
    return null;
  }
}

/** Plan-restricted. Only called when the feature flag is on AND the admin has confirmed their plan supports it. */
export async function beehiivCreateDraftPost(input: { title: string; subtitle?: string | null; html: string }) {
  const b = await getBeehiiv();
  if (!b) throw new ProviderError("Beehiiv is not configured.");
  const r = await call<{ data?: { id?: string; web_url?: string; status?: string } }>(b.apiKey, `/publications/${encodeURIComponent(b.config.publicationId)}/posts`, {
    method: "POST",
    body: JSON.stringify({ title: input.title, subtitle: input.subtitle ?? undefined, body_content: input.html, status: "draft" }),
  });
  return { id: r?.data?.id ?? null, url: r?.data?.web_url ?? null, status: r?.data?.status ?? null };
}
