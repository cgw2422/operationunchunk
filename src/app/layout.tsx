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

/** iOS home-screen splash screens: [image w, h, device css w, h, pixel ratio]. Android builds its own from the manifest. */
const SPLASH: [number, number, number, number, number][] = [
  [1290, 2796, 430, 932, 3], [1179, 2556, 393, 852, 3], [1170, 2532, 390, 844, 3], [1284, 2778, 428, 926, 3], [1125, 2436, 375, 812, 3],
  [1242, 2688, 414, 896, 3], [828, 1792, 414, 896, 2], [750, 1334, 375, 667, 2], [1640, 2360, 820, 1180, 2], [2048, 2732, 1024, 1366, 2],
];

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
  appleWebApp: {
    capable: true,
    title: "UnChunk",
    statusBarStyle: "default",
    startupImage: SPLASH.map(([w, h, dw, dh, r]) => ({ url: `/splash/splash-${w}x${h}.png`, media: `(device-width: ${dw}px) and (device-height: ${dh}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)` })),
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
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
