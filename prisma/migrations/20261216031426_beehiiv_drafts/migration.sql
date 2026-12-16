-- AlterTable
ALTER TABLE "NewsletterIssue" ADD COLUMN     "beehiivEditorUrl" TEXT,
ADD COLUMN     "beehiivPostId" TEXT,
ADD COLUMN     "beehiivSyncedAt" TIMESTAMP(3),
ADD COLUMN     "webPublishedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "NewsletterSignup" ADD COLUMN     "providerCheckedAt" TIMESTAMP(3),
ADD COLUMN     "providerStatus" TEXT;

-- Issues already confirmed as sent stay in the public archive (archived ones stay hidden but keep their date).
UPDATE "NewsletterIssue" SET "webPublishedAt" = COALESCE("sentAt", "approvedAt", "updatedAt") WHERE "status" IN ('SENT', 'ARCHIVED') AND "webPublishedAt" IS NULL;
-- Drafts created earlier through the API keep their Beehiiv post ID.
UPDATE "NewsletterIssue" SET "beehiivPostId" = "externalId" WHERE "externalId" LIKE 'post\_%' AND "beehiivPostId" IS NULL;
