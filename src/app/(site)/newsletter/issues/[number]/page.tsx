import { ogImageFor } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatLongDate, fromDbDate } from "@/shared/dates";
import { NewsletterForm } from "@/components/site/NewsletterForm";
import { getSettings } from "@/lib/settings";

type Props = { params: Promise<{ number: string }> };
async function load(n: string) {
  const num = Number(n);
  if (!Number.isInteger(num) || num < 1) return null;
  // Only issues confirmed as SENT are public. Content is the immutable approval snapshot.
  return db.newsletterIssue.findFirst({ where: { issueNumber: num, status: "SENT", isDevSeed: false }, select: { issueNumber: true, title: true, subject: true, previewText: true, issueDate: true, html: true, coverImageId: true } });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const i = await load((await params).number);
  if (!i) return { title: "Not found" };
  return { title: `${i.subject} — The Daily Unchunk #${String(i.issueNumber).padStart(3, "0")}`, description: i.previewText ?? undefined, alternates: { canonical: `/newsletter/issues/${i.issueNumber}` }, openGraph: { images: [await ogImageFor(i.coverImageId, i.subject)] } };
}

export default async function IssuePage({ params }: Props) {
  const i = await load((await params).number);
  if (!i || !i.html) notFound();
  const s = await getSettings();
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link href="/newsletter" className="text-sm font-semibold text-mission underline">← All issues</Link>
      <p className="eyebrow mt-4 text-mission">The Daily Unchunk · Issue #{String(i.issueNumber).padStart(3, "0")} · {formatLongDate(fromDbDate(i.issueDate))}</p>
      <h1 className="font-display text-5xl">{i.subject}</h1>
      {/* The email HTML is rendered in a sandboxed frame (no scripts, isolated styles). */}
      <iframe title={`Newsletter issue ${i.issueNumber}`} srcDoc={i.html} sandbox="allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation" className="mt-6 h-[1400px] w-full border-2 border-charcoal bg-white" />
      <div className="canvas-green mt-10 p-6 text-bone"><p className="font-display text-3xl">Get the next one in your inbox</p><div className="mt-3"><NewsletterForm source="newsletter_archive" dark compact consentText={s.newsletter.consentText} buttonLabel={s.newsletter.buttonLabel} /></div></div>
    </div>
  );
}
