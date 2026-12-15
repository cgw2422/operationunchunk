import { getPage, pageMetadata } from "@/lib/public/pages";
import { PageHero, PageSections, Container, NewsletterCta } from "@/components/site/PageParts";

export const generateMetadata = () => pageMetadata("my-why", "My Why");

export default async function MyWhy() {
  const p = await getPage("my-why");
  return (
    <>
      <PageHero eyebrow="Faith. Family. One Mission." title={p?.title ?? "My Why"} subtitle={p?.subtitle} />
      <Container narrow>
        <PageSections sections={p?.sections ?? []} />
        <NewsletterCta />
      </Container>
    </>
  );
}
