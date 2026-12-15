import { getPage, pageMetadata } from "@/lib/public/pages";
import { PageHero, PageSections, Container, NewsletterCta } from "@/components/site/PageParts";
import { MissionGlance } from "@/components/site/MissionGlance";
import Link from "next/link";

export const generateMetadata = () => pageMetadata("my-journey", "My Journey");

export default async function MyJourney() {
  const p = await getPage("my-journey");
  return (
    <>
      <PageHero eyebrow="Operation Unchunk" title={p?.title ?? "My Journey"} subtitle={p?.subtitle} />
      <Container narrow>
        <PageSections sections={p?.sections ?? []} />
        <div className="mt-14"><MissionGlance variant="page" /></div>
        <p className="mt-8 flex flex-wrap gap-3"><Link href="/daily-logs" className="btn btn-primary">Read the Daily Logs</Link><Link href="/progress" className="btn btn-outline">See the progress</Link></p>
        <NewsletterCta />
      </Container>
    </>
  );
}
