import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { AnalyticsBeacon } from "@/components/site/Analytics";

export const dynamic = "force-dynamic";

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
