import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { defaultOgImage } from "@/lib/seo";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { AnalyticsBeacon } from "@/components/site/Analytics";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const [s, img] = await Promise.all([getSettings(), defaultOgImage()]);
  return {
    title: { absolute: s.seo.defaultTitle, template: `%s${s.seo.titleSuffix}` },
    description: s.seo.defaultDescription,
    openGraph: { type: "website", siteName: "Operation Unchunk", images: [img] },
    twitter: { card: "summary_large_image", images: [img.url] },
  };
}

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="paper flex min-h-screen flex-col">
      <Header />
      <main id="main" className="flex-1">{children}</main>
      <Footer />
      <AnalyticsBeacon />
    </div>
  );
}
