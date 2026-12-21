-- Grouping uses PostGIS. Already enabled by docker/postgres/init.sql locally; Neon allows it too.
CREATE EXTENSION IF NOT EXISTS postgis;

-- CreateEnum
CREATE TYPE "BatchStatus" AS ENUM ('PROPOSED', 'APPROVED', 'REJECTED', 'CANCELLED');

-- AlterTable
ALTER TABLE "dispatches" ADD COLUMN     "batchId" TEXT;

-- CreateTable
CREATE TABLE "delivery_batches" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "status" "BatchStatus" NOT NULL DEFAULT 'PROPOSED',
    "driverId" TEXT,
    "vehicleId" TEXT,
    "loadKg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "capacityKg" DOUBLE PRECISION,
    "distanceKm" DOUBLE PRECISION NOT NULL,
    "durationMin" INTEGER NOT NULL,
    "separateKm" DOUBLE PRECISION NOT NULL,
    "separateMin" INTEGER NOT NULL,
    "routeEstimated" BOOLEAN NOT NULL DEFAULT true,
    "summary" JSONB NOT NULL,
    "createdById" TEXT NOT NULL,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_batch_stops" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "etaMin" INTEGER NOT NULL,
    "deadlineAt" TIMESTAMP(3),
    "slackMin" INTEGER,

    CONSTRAINT "delivery_batch_stops_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "delivery_batches_organizationId_status_idx" ON "delivery_batches"("organizationId", "status");

-- CreateIndex
CREATE INDEX "delivery_batch_stops_batchId_sequence_idx" ON "delivery_batch_stops"("batchId", "sequence");

-- CreateIndex
CREATE INDEX "delivery_batch_stops_orderId_idx" ON "delivery_batch_stops"("orderId");

-- AddForeignKey
ALTER TABLE "dispatches" ADD CONSTRAINT "dispatches_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "delivery_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_batches" ADD CONSTRAINT "delivery_batches_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_batch_stops" ADD CONSTRAINT "delivery_batch_stops_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "delivery_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_batch_stops" ADD CONSTRAINT "delivery_batch_stops_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_batch_stops" ADD CONSTRAINT "delivery_batch_stops_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
