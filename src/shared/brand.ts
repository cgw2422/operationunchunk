// Paths of the processed, approved brand assets (built by `npm run brand:build` from
// operation-unchunk-brand-assets/). Kept in one place so pages, email and graphics agree.

/** Default social sharing image: the supplied 1200×630 publication thumbnail, unchanged. */
export const DEFAULT_OG_IMAGE = "/brand/og-default.png";

export const BRAND_ASSETS = {
  /** Primary logo, transparent. For light (bone/cream) backgrounds: its tagline text is dark. */
  primary: { src: "/brand/logo-primary", width: 928, height: 510, sizes: [240, 480] },
  /** Standalone shield logo, transparent. Has its own dark frame, so it works on any background. */
  badge: { src: "/brand/logo-badge", width: 1409, height: 1001, sizes: [200, 400, 800] },
  /** Compact script wordmark without tagline. */
  wordmark: { src: "/brand/wordmark", width: 374, height: 190, sizes: [200] },
  circle: { src: "/brand/badge-circle", width: 538, height: 527, sizes: [160, 320] },
  mountain: { src: "/brand/mountain", width: 313, height: 173, sizes: [160] },
  tagline: { src: "/brand/tagline", width: 380, height: 206, sizes: [200] },
} as const;

export type BrandAssetKey = keyof typeof BRAND_ASSETS;
