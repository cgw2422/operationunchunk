// Transactional email (account emails such as password reset). Newsletters are NOT sent from here —
// they go through the newsletter provider (Beehiiv) or manual export.
//
// Supported providers (configure one):
//   EMAIL_PROVIDER=resend    RESEND_API_KEY=...         EMAIL_FROM="Operation Unchunk <no-reply@operationunchunk.com>"
//   EMAIL_PROVIDER=postmark  POSTMARK_SERVER_TOKEN=...  EMAIL_FROM="Operation Unchunk <no-reply@operationunchunk.com>"
// The sending domain must be verified with the provider (SPF/DKIM) before mail will be delivered.
// A successful result only means the provider ACCEPTED the message; it does not prove delivery.

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Provider tag/stream for filtering in the provider's dashboard. Must not contain personal data. */
  tag?: string;
}
export type SendResult = { ok: true; provider: string; messageId: string | null } | { ok: false; provider: string | null; error: string };

type Provider = "resend" | "postmark";

export function emailProvider(): Provider | null {
  const p = process.env.EMAIL_PROVIDER as Provider | undefined;
  if (!process.env.EMAIL_FROM) return null;
  if (p === "resend" && process.env.RESEND_API_KEY) return "resend";
  if (p === "postmark" && process.env.POSTMARK_SERVER_TOKEN) return "postmark";
  return null;
}

export function emailConfigured(): boolean {
  return emailProvider() !== null;
}

/** Test hook: lets integration tests capture outgoing mail without a network call. */
let testOutbox: OutgoingEmail[] | null = null;
export function captureEmailsForTests(on: boolean): OutgoingEmail[] {
  testOutbox = on ? [] : null;
  return testOutbox ?? [];
}

export async function sendTransactionalEmail(msg: OutgoingEmail): Promise<SendResult> {
  if (testOutbox && process.env.NODE_ENV === "test") {
    testOutbox.push(msg);
    return { ok: true, provider: "test", messageId: null };
  }
  const provider = emailProvider();
  if (!provider) return { ok: false, provider: null, error: "No transactional email provider is configured." };
  const from = process.env.EMAIL_FROM!;
  try {
    if (provider === "resend") {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text, tags: msg.tag ? [{ name: "category", value: msg.tag }] : undefined }),
        signal: AbortSignal.timeout(10_000),
      });
      const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!res.ok) return { ok: false, provider, error: `Resend returned ${res.status}${body.message ? `: ${body.message}` : ""}` };
      return { ok: true, provider, messageId: body.id ?? null };
    }
    const res = await fetch("https://api.postmarkapp.com/email", {
      method: "POST",
      headers: { "X-Postmark-Server-Token": process.env.POSTMARK_SERVER_TOKEN!, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ From: from, To: msg.to, Subject: msg.subject, HtmlBody: msg.html, TextBody: msg.text, Tag: msg.tag, MessageStream: "outbound" }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => ({}))) as { MessageID?: string; Message?: string; ErrorCode?: number };
    if (!res.ok || (body.ErrorCode && body.ErrorCode !== 0)) return { ok: false, provider, error: `Postmark returned ${res.status}${body.Message ? `: ${body.Message}` : ""}` };
    return { ok: true, provider, messageId: body.MessageID ?? null };
  } catch (e) {
    return { ok: false, provider, error: `Couldn't reach ${provider}: ${(e as Error).name}` };
  }
}
