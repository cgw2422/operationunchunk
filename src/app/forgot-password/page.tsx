import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/app/login/AuthShell";
import { emailConfigured } from "@/lib/email";
import { ForgotForm } from "./ForgotForm";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function ForgotPasswordPage() {
  const configured = emailConfigured();
  return (
    <AuthShell title="Forgot password">
      {configured ? (
        <>
          <p className="mb-4 text-sm text-stone-700">Enter the email you sign in with. We&apos;ll send a link to choose a new password.</p>
          <ForgotForm />
        </>
      ) : (
        <div role="status" className="space-y-3 text-sm">
          <p className="rounded-md border-l-4 border-signal bg-bone-200 px-4 py-3">
            Password-reset email isn&apos;t set up on this site yet, so a reset link can&apos;t be sent.
          </p>
          <p className="text-stone-700">
            The site owner can reset a password from the server with <code className="rounded bg-stone-200 px-1">npm run account:reset-password</code>, or configure an email provider (see DEPLOYMENT.md → Password reset email).
          </p>
        </div>
      )}
      <p className="mt-5 text-sm"><Link href="/login" className="text-mission underline">← Back to sign in</Link></p>
    </AuthShell>
  );
}
