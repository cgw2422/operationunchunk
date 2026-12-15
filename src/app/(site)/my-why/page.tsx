import { getPage, pageMetadata } from "@/lib/public/pages";
import { PageHero, PageSections, Container } from "@/components/site/PageParts";

export const generateMetadata = () => pageMetadata("my-why", "My Why");

export default async function MyWhy() {
  const p = await getPage("my-why");
  return (
    <>
      <PageHero path="/my-why" eyebrow="Faith. Family. One Mission." title={p?.title ?? "My Why"} subtitle={p?.subtitle} />
      <Container>
        <div className="mx-auto max-w-4xl">
          <PageSections sections={p?.sections ?? []} source="my-why" />
        </div>
      </Container>
    </>
  );
}
