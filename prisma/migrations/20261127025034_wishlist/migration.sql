-- CreateTable
CREATE TABLE "WishlistItem" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "text" TEXT,
    "url" TEXT,
    "addedById" TEXT,
    "claimedGiftId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WishlistItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WishlistItem_claimedGiftId_key" ON "WishlistItem"("claimedGiftId");

-- CreateIndex
CREATE INDEX "WishlistItem_personId_idx" ON "WishlistItem"("personId");

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "Person"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_claimedGiftId_fkey" FOREIGN KEY ("claimedGiftId") REFERENCES "Gift"("id") ON DELETE SET NULL ON UPDATE CASCADE;
