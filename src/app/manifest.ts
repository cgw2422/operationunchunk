import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    // id stays "/launch" so already-installed apps are recognised as the same app; it is only an identifier.
    id: "/launch",
    name: "Operation UnChunk",
    short_name: "Unchunk",
    description: "Faith. Family. One mission. Private daily tracking for Operation UnChunk.",
    orientation: "portrait",
    // Mission Control. Signed-out visitors are sent to /login?next=/app by the app itself.
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#F5F0E6",
    theme_color: "#20231E",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Daily check-in", url: "/app/check-in" },
      { name: "Log water", url: "/app/water" },
      { name: "Mission Control", url: "/app" },
      { name: "Complete Today's Mission", url: "/app/mission" },
    ],
  };
}
