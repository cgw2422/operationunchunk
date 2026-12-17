import type { Metadata } from "next";
import { SignOutForm } from "@/components/app/SignOutForm";
import Link from "next/link";
import { requireAdminPage } from "@/lib/auth/session";
import { can } from "@/lib/auth/core";
import { AdminNav } from "@/components/admin/AdminNav";
import { BrandImage } from "@/components/brand/BrandImage";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin · Operation Unchunk" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireAdminPage("/admin");
  return (
    <div className="min-h-screen bg-bone">
      <a href="#admin-main" className="skip-link">Skip to content</a>
      <header className="sticky top-0 z-50 flex h-14 items-center justify-between gap-3 border-b border-white/10 bg-charcoal px-4 text-bone">
        <div className="flex items-center gap-3">
          <Link href="/admin" className="flex items-center gap-2"><BrandImage asset="circle" height={36} alt="" /><span className="font-display text-xl">Unchunk HQ</span></Link>
          <AdminNav perms={[...u.permissions]} mode="mobile" />
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Link href="/" className="btn btn-ghost btn-sm text-bone" target="_blank">View site</Link>
          {can(u, "tracking.own") && <Link href="/app" className="btn btn-ghost btn-sm hidden text-bone sm:inline-flex">My Operation</Link>}
          <SignOutForm className="btn btn-ghost btn-sm text-bone" />
        </div>
      </header>
      <div className="flex">
        <AdminNav perms={[...u.permissions]} mode="desktop" />
        <main id="admin-main" className="min-w-0 flex-1 px-4 py-6 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
