-- CreateEnum
CREATE TYPE "PlanType" AS ENUM ('CASH', 'WEIGHT');

-- CreateEnum
CREATE TYPE "MetalType" AS ENUM ('ALL', 'GOLD', 'SILVER');

-- CreateEnum
CREATE TYPE "Purity" AS ENUM ('KT18', 'KT22', 'KT24');

-- CreateEnum
CREATE TYPE "PlanFrequency" AS ENUM ('RECURRING', 'FLEXIBLE', 'ONETIME');

-- CreateEnum
CREATE TYPE "Status" AS ENUM ('PUBLISH', 'UNPUBLISH');

-- CreateTable
CREATE TABLE "chit_plans" (
    "id" SERIAL NOT NULL,
    "planType" "PlanType" NOT NULL,
    "planName" VARCHAR(100) NOT NULL,
    "metalType" "MetalType" NOT NULL,
    "purity" "Purity" NOT NULL,
    "applyNoWastage" BOOLEAN NOT NULL DEFAULT false,
    "wastageDiscount" DECIMAL(10,2),
    "applyMakingCharges" BOOLEAN NOT NULL DEFAULT false,
    "planFrequency" "PlanFrequency" NOT NULL,
    "frequencyAndAmounts" JSONB NOT NULL,
    "payOtherDues" BOOLEAN NOT NULL DEFAULT false,
    "pastDueCountLimit" INTEGER,
    "advanceDueCountLimit" INTEGER,
    "lapseDateExtension" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "benefits" TEXT,
    "giftEnabled" BOOLEAN NOT NULL DEFAULT false,
    "giftMandatory" BOOLEAN,
    "gift" VARCHAR(255),
    "giftVoucherEnabled" BOOLEAN NOT NULL DEFAULT false,
    "giftVoucher" VARCHAR(255),
    "offerEnabled" BOOLEAN NOT NULL DEFAULT false,
    "offerProduct" VARCHAR(255),
    "status" "Status" NOT NULL DEFAULT 'UNPUBLISH',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chit_plans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "chit_plans_planName_key" ON "chit_plans"("planName");
