-- AlterTable
ALTER TABLE "PublishedDay" ADD COLUMN     "articleId" TEXT,
ADD COLUMN     "highlights" JSONB NOT NULL DEFAULT '[]';
