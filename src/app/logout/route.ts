import { endSession } from "@/lib/auth/session";
import { sameOrigin } from "@/lib/request";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  await endSession();
  // Relative Location: req.url is the container's internal address behind the proxy.
  return new Response(null, { status: 303, headers: { Location: "/login", "Cache-Control": "no-store" } });
}
