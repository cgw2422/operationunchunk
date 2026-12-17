import { NextResponse, type NextRequest } from "next/server";

// Host-based routing:
//   app.operationunchunk.com/*   → /app/*
//   admin.operationunchunk.com/* → /admin/*
// The same pages are also reachable at /app and /admin on any host (useful in development).
const PASSTHROUGH = /^\/(api|_next|media|login|logout|launch|setup|forgot-password|reset-password|preview|offline\.html|offline-checkin\.js|splash|manifest\.webmanifest|sw\.js|icons|email|brand|favicon|robots\.txt|sitemap\.xml)/;

export function proxy(req: NextRequest) {
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").split(":")[0].toLowerCase();
  const url = req.nextUrl;
  const appHost = process.env.APP_HOST?.toLowerCase();
  const adminHost = process.env.ADMIN_HOST?.toLowerCase();
  let res: NextResponse | undefined;

  if (appHost && host === appHost && !url.pathname.startsWith("/app") && !PASSTHROUGH.test(url.pathname)) {
    const u = url.clone();
    u.pathname = `/app${url.pathname === "/" ? "" : url.pathname}`;
    res = NextResponse.rewrite(u);
  } else if (adminHost && host === adminHost && !url.pathname.startsWith("/admin") && !PASSTHROUGH.test(url.pathname)) {
    const u = url.clone();
    u.pathname = `/admin${url.pathname === "/" ? "" : url.pathname}`;
    res = NextResponse.rewrite(u);
  }
  res ??= NextResponse.next();

  const privateArea =
    (appHost && host === appHost) || (adminHost && host === adminHost) || /^\/(app|admin|login|setup|api|preview|forgot-password|reset-password)(\/|$)/.test(url.pathname);
  // Installed app: keep the sign-in cookie alive while it's being used (the server-side session has
  // its own sliding 30-day expiry and is still checked on every request). Refreshed at most daily.
  const session = req.cookies.get("ou_session")?.value;
  const inApp = /^\/(app|admin|launch)(\/|$)/.test(url.pathname) || (!!appHost && host === appHost);
  if (session && inApp && !req.cookies.get("ou_r")) {
    const secure = process.env.NODE_ENV === "production";
    const domain = process.env.COOKIE_DOMAIN || undefined;
    res.cookies.set("ou_session", session, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30, domain });
    res.cookies.set("ou_r", "1", { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24, domain });
  }

  if (privateArea) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("Cache-Control", "private, no-store");
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
