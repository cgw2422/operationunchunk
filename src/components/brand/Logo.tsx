import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { PlaceholderEmblem } from "./Art";
import { cx } from "@/components/ui";

/** Uses the uploaded, approved logo artwork when present (Admin → Branding). */
export async function Logo({ size = 64, dark = false, href = "/", className }: { size?: number; dark?: boolean; href?: string | null; className?: string }) {
  const s = await getSettings();
  const inner = s.brand.logoMediaId ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/media/${s.brand.logoMediaId}`} alt={s.brand.logoAlt || "Operation Unchunk"} style={{ height: size, width: "auto" }} />
  ) : (
    <span className="inline-flex items-center gap-2">
      <PlaceholderEmblem size={size} dark={dark} />
      <span className={cx("font-display leading-none", dark ? "text-bone" : "text-charcoal")} style={{ fontSize: size * 0.32 }}>
        Operation
        <br />
        Unchunk
      </span>
    </span>
  );
  if (!href) return <span className={className}>{inner}</span>;
  return (
    <Link href={href} className={cx("inline-flex items-center", className)} aria-label="Operation Unchunk home">
      {inner}
    </Link>
  );
}
