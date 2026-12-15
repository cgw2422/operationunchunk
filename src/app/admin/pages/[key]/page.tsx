import { notFound } from "next/navigation";
import { requirePermissionPage } from "@/lib/auth/session";
import { getPage } from "@/lib/public/pages";
import { AdminHeader } from "@/components/admin/ui";
import { PageEditor } from "@/components/admin/PageEditor";
import { Alert } from "@/components/ui";

export const metadata = { title: "Edit page" };
export default async function EditPage({ params }: { params: Promise<{ key: string }> }) {
  await requirePermissionPage("settings.manage");
  const p = await getPage((await params).key);
  if (!p) notFound();
  return (
    <div className="max-w-4xl">
      <AdminHeader title={`Edit: ${p.title}`} back={{ href: "/admin/pages", label: "Pages" }} />
      {p.needsLegalReview && <div className="mb-4"><Alert tone="warning" title="Starter draft">This legal page is a general starting point, not legal advice. Have it reviewed by a qualified professional for your situation before relying on it. It doesn&apos;t claim HIPAA compliance.</Alert></div>}
      <PageEditor page={{ key: p.key, title: p.title, subtitle: p.subtitle ?? "", seoTitle: p.seoTitle ?? "", metaDescription: p.metaDescription ?? "", needsLegalReview: p.needsLegalReview, sections: p.sections.map((s) => ({ ...s, body: s.body ?? "" })) }} />
    </div>
  );
}
