import type { Metadata, Viewport } from "next";
import "@fontsource/barlow-condensed/800-italic.css";
import "@fontsource/barlow-condensed/700-italic.css";
import "@fontsource/montserrat/700.css";
import "@fontsource/montserrat/800.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "./globals.css";
import { siteUrl } from "@/lib/env";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl("/")),
  title: { default: "Operation Unchunk — Less Chunk. More Life.", template: "%s | Operation Unchunk" },
  description: "One dad's faith-centered weight-loss journey. Rooted in Faith. Driven by Family. Committed to Change.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icons/icon.svg", apple: "/icons/icon-192.png" },
};

export const viewport: Viewport = {
  themeColor: "#20231E",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
