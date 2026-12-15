import { mediaSrcSet, mediaUrl } from "@/shared/media-url";

/**
 * A public library photo with responsive WebP sizes. Lazy by default; pass `priority` for the
 * above-the-fold hero. `focus` ("x% y%") keeps the important part in view when cropped.
 */
export function MediaImg({
  id, alt, sizes, className, style, focus, priority = false, width, height, max,
}: {
  id: string; alt: string; sizes: string; className?: string; style?: React.CSSProperties; focus?: string;
  priority?: boolean; width?: number | null; height?: number | null; max?: number;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={mediaUrl(id, 1080)}
      srcSet={mediaSrcSet(id, max)}
      sizes={sizes}
      alt={alt}
      width={width ?? undefined}
      height={height ?? undefined}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={className}
      style={{ objectPosition: focus || "50% 50%", ...style }}
    />
  );
}
