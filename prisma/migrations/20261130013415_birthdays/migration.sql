-- CreateEnum
CREATE TYPE "Occasion" AS ENUM ('CHRISTMAS', 'BIRTHDAY');

-- AlterTable
ALTER TABLE "Gift" ADD COLUMN     "occasion" "Occasion" NOT NULL DEFAULT 'CHRISTMAS';

-- AlterTable
ALTER TABLE "Person" ADD COLUMN     "birthdayDay" INTEGER,
ADD COLUMN     "birthdayMonth" INTEGER,
ADD COLUMN     "inBirthdays" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "WishlistItem" ADD COLUMN     "occasion" "Occasion" NOT NULL DEFAULT 'CHRISTMAS';

-- CreateTable
CREATE TABLE "BirthdaySettlement" (
    "year" INTEGER NOT NULL,
    "personId" TEXT NOT NULL,
    "fromHouseholdId" TEXT NOT NULL,
    "toHouseholdId" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "settledById" TEXT,
    "settledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BirthdaySettlement_pkey" PRIMARY KEY ("year","personId","fromHouseholdId","toHouseholdId")
);

-- CreateIndex
CREATE INDEX "BirthdaySettlement_personId_idx" ON "BirthdaySettlement"("personId");

-- CreateIndex
CREATE INDEX "Gift_occasion_year_idx" ON "Gift"("occasion", "year");

-- CreateIndex
CREATE INDEX "WishlistItem_personId_occasion_idx" ON "WishlistItem"("personId", "occasion");

-- AddForeignKey
ALTER TABLE "BirthdaySettlement" ADD CONSTRAINT "BirthdaySettlement_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BirthdaySettlement" ADD CONSTRAINT "BirthdaySettlement_fromHouseholdId_fkey" FOREIGN KEY ("fromHouseholdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BirthdaySettlement" ADD CONSTRAINT "BirthdaySettlement_toHouseholdId_fkey" FOREIGN KEY ("toHouseholdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BirthdaySettlement" ADD CONSTRAINT "BirthdaySettlement_settledById_fkey" FOREIGN KEY ("settledById") REFERENCES "Person"("id") ON DELETE SET NULL ON UPDATE CASCADE;
