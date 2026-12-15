export const PERMISSIONS = {
  ARTICLES_MANAGE: "articles.manage",
  ARTICLES_PUBLISH: "articles.publish",
  NEWSLETTERS_MANAGE: "newsletters.manage",
  NEWSLETTERS_APPROVE: "newsletters.approve",
  SETTINGS_MANAGE: "settings.manage",
  USERS_MANAGE: "users.manage",
  INTEGRATIONS_MANAGE: "integrations.manage",
  MEDIA_MANAGE: "media.manage",
  ANALYTICS_VIEW: "analytics.view",
  TRACKING_OWN: "tracking.own",
  APPROVE_OWN_PUBLIC: "content.approve_own",
} as const;
export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
export const ALL_PERMISSIONS = Object.values(PERMISSIONS) as Permission[];

export const SYSTEM_ROLES: { key: string; name: string; description: string; permissions: Permission[] }[] = [
  { key: "founder", name: "Founder", description: "Full platform access.", permissions: ALL_PERMISSIONS },
  {
    key: "admin",
    name: "Administrator",
    description: "Manages content, newsletter, settings and users. No access to other users' private tracking data.",
    permissions: ALL_PERMISSIONS.filter((p) => p !== "content.approve_own" && p !== "tracking.own"),
  },
  { key: "content_editor", name: "Content editor", description: "Writes and manages articles and media.", permissions: ["articles.manage", "media.manage"] },
  { key: "newsletter_editor", name: "Newsletter editor", description: "Designs newsletter issues.", permissions: ["newsletters.manage", "media.manage"] },
  { key: "member", name: "Standard member", description: "Personal tracking.", permissions: ["tracking.own", "content.approve_own"] },
  { key: "premium_member", name: "Premium member (future)", description: "Personal tracking; premium features via entitlements.", permissions: ["tracking.own", "content.approve_own"] },
];

export const ADMIN_PERMISSIONS: Permission[] = ALL_PERMISSIONS.filter((p) => p !== "tracking.own" && p !== "content.approve_own");
