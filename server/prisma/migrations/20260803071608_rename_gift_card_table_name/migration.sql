/*
  Warnings:

  - You are about to drop the `GiftCard` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropTable
DROP TABLE "GiftCard";

-- CreateTable
CREATE TABLE "gift_card" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "amounts" INTEGER[],
    "defaultAmount" INTEGER NOT NULL,
    "expiryDays" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gift_card_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "gift_card_title_key" ON "gift_card"("title");
