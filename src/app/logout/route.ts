import { endSession } from "@/lib/auth/session";
import { sameOrigin } from "@/lib/request";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  await endSession();
  return NextResponse.redirect(new URL("/login", req.url), 303);
}
