
-- AlterEnum
ALTER TYPE "HealthKind" ADD VALUE 'BLOOD_KETONES';

-- AlterTable
ALTER TABLE "JournalEntry" ADD COLUMN     "articleId" TEXT,
ADD COLUMN     "challenges" TEXT,
ADD COLUMN     "energy" INTEGER,
ADD COLUMN     "faithReflection" TEXT,
ADD COLUMN     "feeling" TEXT,
ADD COLUMN     "lessons" TEXT,
ADD COLUMN     "mood" INTEGER,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "victories" TEXT,
ALTER COLUMN "content" SET DEFAULT '';

-- AlterTable
ALTER TABLE "Milestone" ADD COLUMN     "ruleKey" TEXT;

-- AlterTable
ALTER TABLE "UserPreference" ADD COLUMN     "publicMetrics" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "FastingPeriod" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FastingPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncReceipt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "result" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SyncReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicReading" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "localDate" DATE NOT NULL,
    "measuredAt" TIMESTAMP(3),
    "value" JSONB NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "summaryId" TEXT,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedById" TEXT NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicReading_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FastingPeriod_userId_startedAt_idx" ON "FastingPeriod"("userId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SyncReceipt_userId_clientId_key" ON "SyncReceipt"("userId", "clientId");

-- CreateIndex
CREATE INDEX "PublicReading_userId_metric_localDate_idx" ON "PublicReading"("userId", "metric", "localDate");

-- CreateIndex
CREATE UNIQUE INDEX "PublicReading_userId_sourceKey_key" ON "PublicReading"("userId", "sourceKey");

-- CreateIndex
CREATE UNIQUE INDEX "Milestone_userId_operationId_ruleKey_key" ON "Milestone"("userId", "operationId", "ruleKey");

-- AddForeignKey
ALTER TABLE "FastingPeriod" ADD CONSTRAINT "FastingPeriod_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncReceipt" ADD CONSTRAINT "SyncReceipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicReading" ADD CONSTRAINT "PublicReading_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: values already approved through Complete Today's Mission (PublishedDay) become public
-- readings, so the dashboard and charts read one public source. Nothing private is added here.
INSERT INTO "PublicReading" ("id", "userId", "metric", "localDate", "value", "sourceKey", "summaryId", "approvedAt", "approvedById", "createdAt", "updatedAt")
SELECT 'bf' || md5(pd."id" || m.metric), pd."userId", m.metric, pd."localDate", jsonb_build_object('v', m.v),
       'day:' || to_char(pd."localDate", 'YYYY-MM-DD') || ':' || m.metric, ds."id", pd."approvedAt", pd."approvedById", now(), now()
FROM "PublishedDay" pd
LEFT JOIN "DailySummary" ds ON ds."userId" = pd."userId" AND ds."localDate" = pd."localDate"
CROSS JOIN LATERAL (VALUES
  ('weight',   pd."weightGrams"::numeric),
  ('calories', (pd."stats"->>'calories')::numeric),
  ('protein',  (pd."stats"->>'proteinG')::numeric),
  ('water',    (pd."stats"->>'waterMl')::numeric),
  ('steps',    (pd."stats"->>'steps')::numeric),
  ('sleep',    (pd."stats"->>'sleepMinutes')::numeric)
) AS m(metric, v)
WHERE pd."revokedAt" IS NULL AND m.v IS NOT NULL
ON CONFLICT ("userId", "sourceKey") DO NOTHING;
