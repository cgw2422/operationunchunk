import { redirect } from "next/navigation";
import { AuthShell } from "../AuthShell";
import { MfaForm } from "./MfaForm";
import { getSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Two-factor verification", robots: { index: false } };

export default async function MfaPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!s.mfaPending) redirect("/app");
  const { next } = await searchParams;
  return (
    <AuthShell title="Verify it's you">
      <p className="mb-4 text-sm text-stone-700">Enter the code from your authenticator app.</p>
      <MfaForm next={next} />
    </AuthShell>
  );
}
