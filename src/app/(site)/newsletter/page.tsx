import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { PageHero, Container } from "@/components/site/PageParts";
import { NewsletterForm } from "@/components/site/NewsletterForm";
import { formatLongDate, fromDbDate } from "@/shared/dates";

export const metadata: Metadata = { title: "The Daily Unchunk Newsletter", description: "Get Cody's daily progress, meals, wins, struggles and faith-based encouragement free in your inbox.", alternates: { canonical: "/newsletter" } };

export default async function NewsletterPage() {
  const s = await getSettings();
  const issues = await db.newsletterIssue.findMany({ where: { status: "SENT", isDevSeed: false }, orderBy: { issueNumber: "desc" }, take: 30, select: { issueNumber: true, subject: true, issueDate: true, previewText: true } });
  return (
    <>
      <PageHero eyebrow="Free · Daily · Unsubscribe anytime" title={s.newsletter.title} subtitle={s.newsletter.copy} />
      <section className="canvas-green text-bone">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-2 md:items-center">
          <div>
            <h2 className="font-display text-4xl sm:text-5xl">Join the Mission</h2>
            <p className="mt-3 text-bone/90">{s.newsletter.description}</p>
            <ul className="mt-4 space-y-1 text-sm text-bone/90">
              <li>✔ The day&apos;s numbers — approved and honest</li><li>✔ What I ate and what I learned</li><li>✔ Wins, struggles and family moments</li><li>✔ Scripture and encouragement for the road</li>
            </ul>
          </div>
          <div className="border-2 border-bone/30 bg-charcoal/40 p-5"><NewsletterForm source="newsletter_page" dark consentText={s.newsletter.consentText} buttonLabel={s.newsletter.buttonLabel} /></div>
        </div>
      </section>
      <Container narrow>
        <h2 className="font-display text-4xl">Past Issues</h2>
        {issues.length === 0 ? <p className="mt-3 text-stone-700">Issue #1 hasn&apos;t gone out yet. Sign up above so you don&apos;t miss it.</p> : (
          <ul className="mt-5 divide-y divide-stone-200 border-y-2 border-charcoal">
            {issues.map((i) => (
              <li key={i.issueNumber} className="py-3"><Link href={`/newsletter/issues/${i.issueNumber}`} className="group block"><span className="eyebrow !text-[0.7rem] text-mission">Issue #{String(i.issueNumber).padStart(3, "0")} · {formatLongDate(fromDbDate(i.issueDate))}</span><span className="block font-heading text-lg font-extrabold group-hover:text-mission">{i.subject}</span>{i.previewText && <span className="block text-sm text-stone-700">{i.previewText}</span>}</Link></li>
            ))}
          </ul>
        )}
      </Container>
    </>
  );
}
