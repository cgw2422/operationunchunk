import { BRAND_ASSETS, type BrandAssetKey } from "@/shared/brand";

/**
 * Responsive <picture> for a processed brand asset: WebP with a PNG fallback, sized by `height`
 * (CSS pixels). Width follows the artwork's own aspect ratio so the logo is never distorted.
 */
export function BrandImage({
  asset,
  height,
  alt,
  className,
  priority = false,
  sizesAttr,
  imgClassName,
}: {
  asset: BrandAssetKey;
  height: number;
  alt: string;
  className?: string;
  priority?: boolean;
  sizesAttr?: string;
  /** Responsive height classes; when given, `height` is only the intrinsic/max size. */
  imgClassName?: string;
}) {
  const a = BRAND_ASSETS[asset];
  const width = Math.round((a.width / a.height) * height);
  const set = (ext: string) => [...a.sizes.map((w) => `${a.src}-${w}.${ext} ${w}w`), `${a.src}.${ext} ${a.width}w`].join(", ");
  const sizes = sizesAttr ?? `${width}px`;
  return (
    <picture className={className}>
      <source type="image/webp" srcSet={set("webp")} sizes={sizes} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${a.src}.png`}
        srcSet={set("png")}
        sizes={sizes}
        alt={alt}
        width={width}
        height={height}
        className={imgClassName}
        style={imgClassName ? { width: "auto" } : { height, width: "auto", maxWidth: "100%" }}
        decoding="async"
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
      />
    </picture>
  );
}
