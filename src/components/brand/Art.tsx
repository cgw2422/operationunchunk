import { mountainScene, placeholderEmblem, type ArtColors } from "@/shared/artwork";

export function MountainArt({ className, colors, sun = true, seed, height = 320 }: { className?: string; colors?: ArtColors; sun?: boolean; seed?: number; height?: number }) {
  return <div className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: mountainScene(1200, height, colors, { sun, seed }) }} />;
}

export function PlaceholderEmblem({ size = 64, dark = false, className }: { size?: number; dark?: boolean; className?: string }) {
  return <span className={className} role="img" aria-label="Operation Unchunk" dangerouslySetInnerHTML={{ __html: placeholderEmblem(size, dark).replace('role="img" aria-label="Operation Unchunk"', 'aria-hidden="true"') }} />;
}
