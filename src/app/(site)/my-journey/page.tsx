import { getPage, pageMetadata } from "@/lib/public/pages";
import { PageHero, PageSections, Container } from "@/components/site/PageParts";

export const generateMetadata = () => pageMetadata("my-journey", "My Journey");

export default async function MyJourney() {
  const p = await getPage("my-journey");
  return (
    <>
      <PageHero path="/my-journey" eyebrow="Operation Unchunk" title={p?.title ?? "My Journey"} subtitle={p?.subtitle} />
      <Container>
        <div className="mx-auto max-w-4xl">
          <PageSections sections={p?.sections ?? []} source="my-journey" />
        </div>
      </Container>
    </>
  );
}
