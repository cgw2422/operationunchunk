import { sha256 } from "./crypto";

export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for")?.split(",")[0] || req.headers.get("x-real-ip") || "unknown").trim();
}

/** Hashed rate-limit key — raw IPs are never stored. */
export async function clientKey(req: Request): Promise<string> {
  return sha256(`${process.env.SESSION_SECRET}:${clientIp(req)}`).slice(0, 32);
}

/** CSRF defence for JSON route handlers: Origin (or Referer) must match Host. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin") || req.headers.get("referer");
  if (!origin) return false;
  try {
    const o = new URL(origin);
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
    return o.host === host;
  } catch {
    return false;
  }
}
