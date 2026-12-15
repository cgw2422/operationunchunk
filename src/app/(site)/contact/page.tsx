import { getPage, pageMetadata } from "@/lib/public/pages";
import { PageHero, PageSections, Container } from "@/components/site/PageParts";
import { ContactForm } from "./ContactForm";
import { SocialLinks } from "@/components/site/SocialLinks";
import { getSettings } from "@/lib/settings";

export const generateMetadata = () => pageMetadata("contact", "Contact");

export default async function Contact() {
  const p = await getPage("contact");
  const s = await getSettings();
  return (
    <>
      <PageHero path="/contact" title={p?.title ?? "Contact"} subtitle={p?.subtitle} />
      <Container narrow>
        {p?.sections?.length ? <div className="mb-8"><PageSections sections={p.sections} /></div> : null}
        <ContactForm />
        <div className="mt-10"><SocialLinks social={s.social as unknown as Record<string, string>} /></div>
      </Container>
    </>
  );
}
