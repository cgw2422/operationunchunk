import { db } from "../db";
import { beehiivSubscribe, beehiivSubscriptionStatus, getBeehiiv } from "../integrations/beehiiv";
import { siteUrl } from "../env";

export const SIGNUP_SOURCES = ["homepage", "article", "progress", "newsletter", "footer", "social", "my-journey", "my-why", "daily-logs", "faith", "family", "what-i-eat", "recipes", "videos", "milestones", "articles", "header", "other"] as const;

/** Records consent and forwards to Beehiiv (the source of truth for subscription status). */
export async function handleSignup(input: { email: string; source: string; consentText: string; utmSource?: string | null; utmMedium?: string | null; utmCampaign?: string | null }) {
  const email = input.email.trim().toLowerCase();
  const source = (SIGNUP_SOURCES as readonly string[]).includes(input.source) ? input.source : "other";
  const already = await db.newsletterSignup.findFirst({ where: { email, status: "SYNCED" } });
  if (already) return { ok: true, synced: true, duplicate: true };
  const pending = await db.newsletterSignup.findFirst({ where: { email, status: { in: ["PENDING", "FAILED"] } } });
  const row = pending
    ? await db.newsletterSignup.update({ where: { id: pending.id }, data: { source, consentText: input.consentText, consentAt: new Date() } })
    : await db.newsletterSignup.create({
        data: { email, source, consentText: input.consentText, utmSource: input.utmSource?.slice(0, 100), utmMedium: input.utmMedium?.slice(0, 100), utmCampaign: input.utmCampaign?.slice(0, 100) },
      });
  return syncSignup(row.id);
}

export async function syncSignup(id: string) {
  const row = await db.newsletterSignup.findUniqueOrThrow({ where: { id } });
  if (!(await getBeehiiv())) return { ok: true, synced: false };
  try {
    const r = await beehiivSubscribe(row.email, { utmSource: row.utmSource ?? `website-${row.source}`, utmMedium: row.utmMedium, utmCampaign: row.utmCampaign, referringSite: siteUrl("/") });
    await db.newsletterSignup.update({ where: { id }, data: { status: "SYNCED", providerSubscriptionId: r.id, providerStatus: r.status, providerCheckedAt: new Date(), lastError: null, attempts: { increment: 1 } } });
    return { ok: true, synced: true };
  } catch (e) {
    await db.newsletterSignup.update({ where: { id }, data: { status: "FAILED", lastError: (e as Error).message.slice(0, 300), attempts: { increment: 1 } } });
    return { ok: true, synced: false };
  }
}

export async function retryPendingSignups(limit = 50) {
  if (!(await getBeehiiv())) return 0;
  const rows = await db.newsletterSignup.findMany({ where: { status: { in: ["PENDING", "FAILED"] }, attempts: { lt: 8 } }, take: limit, orderBy: { createdAt: "asc" } });
  let n = 0;
  for (const r of rows) if ((await syncSignup(r.id)).synced) n++;
  return n;
}

/**
 * Beehiiv is the source of truth for who is subscribed. Pulls the current status (active, inactive
 * after an unsubscribe, pending, …) for synced signups, least recently checked first.
 */
export async function refreshSubscriberStatuses(limit = 50) {
  if (!(await getBeehiiv())) return { checked: 0, inactive: 0 };
  const rows = await db.newsletterSignup.findMany({ where: { status: "SYNCED" }, orderBy: [{ providerCheckedAt: { sort: "asc", nulls: "first" } }], take: limit, select: { id: true, email: true } });
  let checked = 0, inactive = 0;
  for (const r of rows) {
    try {
      const st = await beehiivSubscriptionStatus(r.email);
      await db.newsletterSignup.update({ where: { id: r.id }, data: { providerStatus: st, providerCheckedAt: new Date() } });
      checked++;
      if (st === "inactive") inactive++;
    } catch {
      break; // Beehiiv unavailable or rate-limited: try again next run
    }
  }
  return { checked, inactive };
}
