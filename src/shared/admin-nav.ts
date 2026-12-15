import type { Permission } from "./permissions";

export const ADMIN_NAV: { title: string; items: [href: string, label: string, perm?: Permission][] }[] = [
  { title: "Overview", items: [["/admin", "Dashboard"], ["/admin/calendar", "Publishing calendar", "articles.manage"]] },
  { title: "Content", items: [["/admin/articles", "Articles", "articles.manage"], ["/admin/categories", "Categories & tags", "articles.manage"], ["/admin/pages", "Pages", "settings.manage"], ["/admin/videos", "Videos", "articles.manage"], ["/admin/milestones", "Public milestones", "articles.publish"], ["/admin/media", "Media library", "media.manage"], ["/admin/scripture", "Scripture library", "articles.manage"]] },
  { title: "Newsletter", items: [["/admin/newsletters", "Issues", "newsletters.manage"], ["/admin/newsletters/templates", "Templates & blocks", "newsletters.manage"], ["/admin/newsletters/welcome", "Welcome email", "newsletters.manage"], ["/admin/subscribers", "Subscribers", "newsletters.manage"], ["/admin/social", "Social graphics", "articles.manage"]] },
  { title: "Insights", items: [["/admin/analytics", "Analytics", "analytics.view"], ["/admin/messages", "Messages", "settings.manage"], ["/admin/audit", "Audit log", "users.manage"]] },
  { title: "System", items: [["/admin/settings", "Site settings", "settings.manage"], ["/admin/integrations", "Integrations", "integrations.manage"], ["/admin/flags", "Feature flags", "settings.manage"], ["/admin/users", "Users & roles", "users.manage"], ["/admin/jobs", "Scheduled jobs", "articles.publish"]] },
];
