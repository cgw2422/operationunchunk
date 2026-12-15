import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "./AuthShell";
import { LoginForm } from "./LoginForm";
import { getCurrentUser } from "@/lib/auth/session";
import { founderExists } from "@/lib/founder";
import Link from "next/link";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect(next && next.startsWith("/") ? next : "/app");
  const hasFounder = await founderExists();
  return (
    <AuthShell title="Sign in">
      <p className="mb-4 text-sm text-stone-700">My Operation and the admin dashboard are private. Public registration is not open yet.</p>
      <LoginForm next={next} />
      {!hasFounder && (
        <p className="mt-5 text-sm">First time here? <Link className="font-bold text-mission underline" href="/setup">Set up the founder account</Link>.</p>
      )}
      <p className="mt-5 text-sm"><Link href="/" className="text-mission underline">← Back to operationunchunk.com</Link></p>
    </AuthShell>
  );
}
