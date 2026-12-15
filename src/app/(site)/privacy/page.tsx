import { getPage, pageMetadata } from "@/lib/public/pages";
import { PageHero, PageSections, Container } from "@/components/site/PageParts";

export const generateMetadata = () => pageMetadata("privacy", "Privacy Policy");

export default async function LegalPage() {
  const p = await getPage("privacy");
  return (
    <>
      <PageHero title={p?.title ?? "Privacy Policy"} subtitle={p?.subtitle} />
      <Container narrow>
        <p className="mb-8 text-sm text-stone-700">Last updated {p?.updatedAt.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</p>
        <PageSections sections={p?.sections ?? []} />
      </Container>
    </>
  );
}
