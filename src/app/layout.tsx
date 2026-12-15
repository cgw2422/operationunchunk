import type { Metadata, Viewport } from "next";
import "@fontsource/barlow-condensed/800-italic.css";
import "@fontsource/barlow-condensed/700-italic.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/montserrat/700.css";
import "@fontsource/montserrat/800.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./globals.css";
import { siteUrl } from "@/lib/env";
import { DEFAULT_OG_IMAGE } from "@/shared/brand";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl("/")),
  title: { default: "Operation Unchunk — Less Chunk. More Life.", template: "%s | Operation Unchunk" },
  description: "One dad's faith-centered weight-loss journey. Rooted in Faith. Driven by Family. Committed to Change.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/favicon-32.png", type: "image/png", sizes: "32x32" },
      { url: "/icons/favicon-16.png", type: "image/png", sizes: "16x16" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    type: "website",
    siteName: "Operation Unchunk",
    images: [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630, alt: "Operation Unchunk — Less Chunk. More Life. Faith, Family, Health." }],
  },
  twitter: { card: "summary_large_image", images: [DEFAULT_OG_IMAGE] },
};

export const viewport: Viewport = {
  themeColor: "#20231E",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
