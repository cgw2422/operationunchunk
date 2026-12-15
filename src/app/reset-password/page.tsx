import type { Metadata } from "next";
import { AuthShell } from "@/app/login/AuthShell";
import { ResetForm } from "./ResetForm";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function ResetPasswordPage() {
  return (
    <AuthShell title="New password">
      <ResetForm minLength={MIN_PASSWORD_LENGTH} />
    </AuthShell>
  );
}
