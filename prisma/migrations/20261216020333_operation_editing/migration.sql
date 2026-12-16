-- AlterEnum
ALTER TYPE "OperationStatus" ADD VALUE 'PAUSED';

-- AlterTable
ALTER TABLE "Operation" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "coverImageId" TEXT,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "faithGoals" TEXT,
ADD COLUMN     "familyGoals" TEXT,
ADD COLUMN     "goalCarbsG" INTEGER,
ADD COLUMN     "goalExerciseMinutes" INTEGER,
ADD COLUMN     "goalFatG" INTEGER,
ADD COLUMN     "goalFiberG" INTEGER,
ADD COLUMN     "goalWorkoutsPerWeek" INTEGER,
ADD COLUMN     "motivation" TEXT,
ADD COLUMN     "pausedAt" TIMESTAMP(3),
ADD COLUMN     "targetDate" DATE;

-- CreateTable
CREATE TABLE "OperationChange" (
    "id" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "fromValue" JSONB,
    "toValue" JSONB,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OperationChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OperationChange_operationId_createdAt_idx" ON "OperationChange"("operationId", "createdAt");

-- AddForeignKey
ALTER TABLE "OperationChange" ADD CONSTRAINT "OperationChange_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "Operation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
