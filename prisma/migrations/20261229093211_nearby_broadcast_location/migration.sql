-- CreateEnum
CREATE TYPE "TargetStatus" AS ENUM ('PENDING', 'DECLINED', 'ACCEPTED', 'SUPERSEDED');

-- DropForeignKey
ALTER TABLE "BloodRequest" DROP CONSTRAINT "BloodRequest_facilityId_fkey";

-- AlterTable
ALTER TABLE "BloodRequest" ADD COLUMN     "assignedDistanceKm" DOUBLE PRECISION,
ADD COLUMN     "requesterLat" DOUBLE PRECISION,
ADD COLUMN     "requesterLng" DOUBLE PRECISION,
ADD COLUMN     "searchRadiusKm" INTEGER NOT NULL DEFAULT 50,
ALTER COLUMN "facilityId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "address" TEXT,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "BloodRequestTarget" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "distanceKm" DOUBLE PRECISION NOT NULL,
    "status" "TargetStatus" NOT NULL DEFAULT 'PENDING',
    "declineReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BloodRequestTarget_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BloodRequestTarget_facilityId_status_idx" ON "BloodRequestTarget"("facilityId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "BloodRequestTarget_requestId_facilityId_key" ON "BloodRequestTarget"("requestId", "facilityId");

-- AddForeignKey
ALTER TABLE "BloodRequest" ADD CONSTRAINT "BloodRequest_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "Facility"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodRequestTarget" ADD CONSTRAINT "BloodRequestTarget_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "BloodRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BloodRequestTarget" ADD CONSTRAINT "BloodRequestTarget_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "Facility"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
