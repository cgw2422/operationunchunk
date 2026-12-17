import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";

export const dynamic = "force-dynamic";

/** Home-screen app start: signed-in trackers open Mission Control; everyone else sees the public site. */
export async function GET(req: Request) {
  const u = await getCurrentUser();
  const to = u && can(u, "tracking.own") ? "/app" : "/";
  const res = NextResponse.redirect(new URL(to, req.url), 307);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
