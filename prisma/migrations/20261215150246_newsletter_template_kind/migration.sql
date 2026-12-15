-- AlterTable
ALTER TABLE "NewsletterTemplate" ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'issue',
ADD COLUMN     "previewText" TEXT,
ADD COLUMN     "subject" TEXT;
