import { requirePermissionPage } from "@/lib/auth/session";
import { getSettings, NAVIGABLE_ROUTES, PAGE_HEADER_ROUTES } from "@/lib/settings";
import { AdminHeader } from "@/components/admin/ui";
import { SettingsEditor } from "@/components/admin/SettingsEditor";

export const metadata = { title: "Site settings" };
export default async function Settings() {
  await requirePermissionPage("settings.manage");
  const s = await getSettings();
  return (
    <div>
      <AdminHeader title="Site settings" description="Homepage text, photos, menu, newsletter copy, links and SEO. Everything here is public." />
      <SettingsEditor settings={JSON.parse(JSON.stringify(s))} routes={NAVIGABLE_ROUTES} pageHeaderRoutes={PAGE_HEADER_ROUTES} />
    </div>
  );
}
