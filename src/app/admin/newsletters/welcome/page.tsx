import { requirePermissionPage } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { cleanBlocks } from "@/lib/newsletter/issues";
import { welcomeEmailBlocks, WELCOME_DEFAULTS } from "@/lib/newsletter/template";
import { getBeehiiv } from "@/lib/integrations/beehiiv";
import { AdminHeader } from "@/components/admin/ui";
import { Alert } from "@/components/ui";
import { NewsletterDesigner } from "@/components/admin/NewsletterDesigner";
import type { NewsletterBlock } from "@/shared/newsletter";
import { todayIn } from "@/shared/dates";

export const metadata = { title: "Welcome email" };

export default async function WelcomePage() {
  await requirePermissionPage("newsletters.manage");
  let t = await db.newsletterTemplate.findFirst({ where: { kind: "welcome" } });
  if (!t) t = await db.newsletterTemplate.create({ data: { kind: "welcome", name: "Welcome email", description: "Sent to new subscribers.", subject: WELCOME_DEFAULTS.subject, previewText: WELCOME_DEFAULTS.previewText, blocks: welcomeEmailBlocks() as never } });
  const [reusable, beehiiv] = await Promise.all([db.reusableBlock.findMany({ where: { scope: "newsletter" }, orderBy: { name: "asc" } }), getBeehiiv()]);
  return (
    <div className="space-y-4">
      <AdminHeader title="Welcome email" description="The email new subscribers receive. Edit it here, preview it, then copy the final HTML into your email platform." back={{ href: "/admin/newsletters", label: "Issues" }} />
      <Alert tone="info" title="How it's delivered">
        {beehiiv ? <>New signups are sent to Beehiiv with “send welcome email” {beehiiv.config.sendWelcomeEmail ? <strong>on</strong> : <strong>off</strong>} (Admin → Integrations). Beehiiv sends the welcome email configured in <em>your Beehiiv dashboard</em>, so paste this content there.</> : <>Beehiiv isn&apos;t connected yet. Signups are stored safely here; once connected, paste this content into Beehiiv&apos;s welcome email settings.</>}
      </Alert>
      <NewsletterDesigner mode="template" welcome id={t.id} refs={{}} templateMeta={{ name: t.name, description: t.description }}
        reusable={reusable.map((r) => ({ id: r.id, name: r.name, block: r.block as unknown as NewsletterBlock }))}
        initial={{ title: t.name, subject: t.subject ?? WELCOME_DEFAULTS.subject, previewText: t.previewText, issueDate: todayIn("UTC"), coverImageId: null, blocks: cleanBlocks(t.blocks) }} />
    </div>
  );
}
