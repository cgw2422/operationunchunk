import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/env";

// Rendered per request so the sitemap URL uses the runtime APP_URL, not the build environment.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/app", "/admin", "/api", "/login", "/setup", "/logout", "/preview", "/forgot-password", "/reset-password"] }],
    sitemap: siteUrl("/sitemap.xml"),
  };
}
