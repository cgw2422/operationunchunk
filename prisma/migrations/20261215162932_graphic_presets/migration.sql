-- CreateTable
CREATE TABLE "GraphicPreset" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "spec" JSONB NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GraphicPreset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GraphicPreset_name_idx" ON "GraphicPreset"("name");
