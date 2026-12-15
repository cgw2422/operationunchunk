import { notFound, redirect } from "next/navigation";
import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { cleanBlocks } from "@/lib/newsletter/issues";
import { AdminHeader } from "@/components/admin/ui";
import { NewsletterDesigner } from "@/components/admin/NewsletterDesigner";
import type { NewsletterBlock } from "@/shared/newsletter";
import { todayIn } from "@/shared/dates";

export const metadata = { title: "Edit template" };

export default async function TemplateEdit({ params }: { params: Promise<{ id: string }> }) {
  await requirePermissionPage("newsletters.manage");
  const { id } = await params;
  const t = await db.newsletterTemplate.findUnique({ where: { id } });
  if (!t) notFound();
  if (t.kind === "welcome") redirect("/admin/newsletters/welcome");
  const reusable = await db.reusableBlock.findMany({ where: { scope: "newsletter" }, orderBy: { name: "asc" } });
  return (
    <div>
      <AdminHeader title="Edit template" description="Templates hold layout and default text only. Data blocks (articles, numbers, photos) are filled in per issue." back={{ href: "/admin/newsletters/templates", label: "Templates" }} />
      <NewsletterDesigner mode="template" id={t.id} refs={{}} templateMeta={{ name: t.name, description: t.description }}
        reusable={reusable.map((r) => ({ id: r.id, name: r.name, block: r.block as unknown as NewsletterBlock }))}
        initial={{ title: t.name, subject: t.subject ?? "", previewText: t.previewText, issueDate: todayIn("UTC"), coverImageId: null, blocks: cleanBlocks(t.blocks) }} />
    </div>
  );
}
