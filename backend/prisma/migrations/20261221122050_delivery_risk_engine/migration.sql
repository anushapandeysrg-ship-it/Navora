-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "riskIntervalMin" INTEGER NOT NULL DEFAULT 5,
ADD COLUMN     "riskLastRunAt" TIMESTAMP(3),
ADD COLUMN     "riskNotifyLevel" TEXT NOT NULL DEFAULT 'HIGH';

-- CreateTable
CREATE TABLE "delivery_risk_assessments" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "level" TEXT NOT NULL,
    "breakdown" JSONB NOT NULL,
    "reasons" JSONB NOT NULL,
    "actions" JSONB NOT NULL,
    "projectedArrivalAt" TIMESTAMP(3),
    "deadlineAt" TIMESTAMP(3),
    "assessedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_risk_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "delivery_risk_assessments_organizationId_assessedAt_idx" ON "delivery_risk_assessments"("organizationId", "assessedAt");

-- CreateIndex
CREATE INDEX "delivery_risk_assessments_orderId_assessedAt_idx" ON "delivery_risk_assessments"("orderId", "assessedAt");

-- AddForeignKey
ALTER TABLE "delivery_risk_assessments" ADD CONSTRAINT "delivery_risk_assessments_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_risk_assessments" ADD CONSTRAINT "delivery_risk_assessments_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
