import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { BrandImage } from "./BrandImage";
import { cx } from "@/components/ui";

/**
 * The approved Operation Unchunk logo. `dark` picks the standalone shield logo (it carries its own dark
 * frame, so it reads on dark/green backgrounds); otherwise the primary logo is used. An uploaded logo in
 * Admin → Settings → Branding overrides both.
 */
export async function Logo({ size = 64, dark = false, href = "/", className, priority = false, imgClassName, sizesAttr }: { size?: number; dark?: boolean; href?: string | null; className?: string; priority?: boolean; imgClassName?: string; sizesAttr?: string }) {
  const s = await getSettings();
  const alt = s.brand.logoAlt || "Operation Unchunk";
  const inner = s.brand.logoMediaId ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/media/${s.brand.logoMediaId}`} alt={href ? "" : alt} className={imgClassName} style={imgClassName ? { width: "auto" } : { height: size, width: "auto" }} />
  ) : (
    <BrandImage asset={dark ? "badge" : "primary"} height={size} alt={href ? "" : alt} priority={priority} imgClassName={imgClassName} sizesAttr={sizesAttr} />
  );
  if (!href) return <span className={className}>{inner}</span>;
  return (
    <Link href={href} className={cx("inline-flex items-center", className)} aria-label={`${alt} — home`}>
      {inner}
    </Link>
  );
}
