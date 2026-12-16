// TikTok Login Kit redirect URI. Register exactly this URL in your TikTok developer app:
//   <APP_URL>/api/tiktok/callback
// Verifies the anti-forgery state cookie and the signed-in admin before exchanging the code.
import { NextResponse } from "next/server";
import { siteUrl } from "@/lib/env";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";
import { safeEqual } from "@/lib/crypto";
import { completeOAuth, TIKTOK_STATE_COOKIE } from "@/lib/integrations/tiktok";

export const dynamic = "force-dynamic";


function back(req: Request, msg: string) {
  const u = new URL(siteUrl("/admin/videos"));
  u.searchParams.set("msg", msg);
  return NextResponse.redirect(u);
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const expected = jar.get(TIKTOK_STATE_COOKIE)?.value ?? "";
  jar.delete(TIKTOK_STATE_COOKIE);
  const user = await getCurrentUser();
  if (!user || !can(user, "integrations.manage")) return NextResponse.redirect(new URL(siteUrl("/login?next=%2Fadmin%2Fvideos")));
  const state = url.searchParams.get("state") ?? "";
  if (!expected || !state || !safeEqual(state, expected)) return back(req, "⚠️ TikTok sign-in expired or didn't match. Try Connect TikTok again.");
  const err = url.searchParams.get("error");
  if (err) return back(req, `⚠️ TikTok didn't connect: ${(url.searchParams.get("error_description") || err).slice(0, 160)}`);
  const code = url.searchParams.get("code");
  if (!code) return back(req, "⚠️ TikTok didn't return an authorization code.");
  try {
    await completeOAuth(code, user.id);
  } catch (e) {
    return back(req, `⚠️ ${(e as Error).message.slice(0, 200)}`);
  }
  return back(req, "TikTok connected. Press “Sync TikTok Videos” to import your videos.");
}
