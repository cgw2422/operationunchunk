import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";

export const dynamic = "force-dynamic";

/**
 * Kept for home-screen apps installed before the manifest's start_url became /app (iOS keeps the start URL it
 * was installed with). Signed-in trackers go to Mission Control; anyone else signs in first.
 *
 * The Location header is relative on purpose: behind Railway's proxy `req.url` is the container's internal
 * address (http://0.0.0.0:8080), so an absolute URL built from it sends the phone somewhere it can't reach.
 */
export async function GET() {
  const u = await getCurrentUser();
  const to = u && can(u, "tracking.own") ? "/app" : "/login?next=%2Fapp";
  return new Response(null, { status: 307, headers: { Location: to, "Cache-Control": "no-store" } });
}
