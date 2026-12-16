-- AlterTable
ALTER TABLE "Video" ADD COLUMN "tiktokId" TEXT,
ADD COLUMN "source" TEXT NOT NULL DEFAULT 'manual',
ADD COLUMN "durationSec" INTEGER,
ADD COLUMN "remoteThumbnailUrl" TEXT,
ADD COLUMN "remoteThumbnailExpiresAt" TIMESTAMP(3),
ADD COLUMN "titleEdited" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "customThumbnail" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "syncedAt" TIMESTAMP(3);

-- Existing TikTok links get their post ID so they're never imported twice.
UPDATE "Video" v SET "tiktokId" = substring(v."url" from '/video/([0-9]{8,25})')
WHERE v."platform" = 'TIKTOK' AND v."url" ~ '/video/[0-9]{8,25}'
  AND v."id" = (SELECT o."id" FROM "Video" o WHERE substring(o."url" from '/video/([0-9]{8,25})') = substring(v."url" from '/video/([0-9]{8,25})') ORDER BY o."createdAt" LIMIT 1);
-- Thumbnails added by hand count as custom.
UPDATE "Video" SET "customThumbnail" = true WHERE "thumbnailId" IS NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Video_tiktokId_key" ON "Video"("tiktokId");
