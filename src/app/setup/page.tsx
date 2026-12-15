import { redirect } from "next/navigation";
import { AuthShell } from "../login/AuthShell";
import { SetupForm } from "./SetupForm";
import { founderExists } from "@/lib/founder";

export const dynamic = "force-dynamic";
export const metadata = { title: "Founder setup", robots: { index: false } };

export default async function SetupPage() {
  if (await founderExists()) redirect("/login");
  return (
    <AuthShell title="Founder setup">
      <p className="mb-4 text-sm text-stone-700">Create the one founder account. This page disappears once the founder exists.</p>
      <SetupForm />
    </AuthShell>
  );
}
