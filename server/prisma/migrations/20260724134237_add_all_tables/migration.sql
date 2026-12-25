/*
  Warnings:

  - You are about to drop the `User` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropTable
DROP TABLE "User";

-- CreateTable
CREATE TABLE "roles" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(160) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role_id" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "metal_rates" (
    "id" SERIAL NOT NULL,
    "metal_type" VARCHAR(20) NOT NULL,
    "label" VARCHAR(50) NOT NULL,
    "rate_update_type" VARCHAR(20) NOT NULL DEFAULT 'manual',
    "rate" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "sell_rate" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "adjustment_type" VARCHAR(10) NOT NULL DEFAULT 'decrease',
    "adjustment_mode" VARCHAR(12) NOT NULL DEFAULT 'amount',
    "adjustment_value" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "currency" VARCHAR(6) NOT NULL DEFAULT 'INR',
    "updated_by" VARCHAR(120),
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "metal_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "metal_rates_history" (
    "id" BIGSERIAL NOT NULL,
    "metal_type" VARCHAR(20) NOT NULL,
    "rate_update_type" VARCHAR(20) NOT NULL,
    "rate" DECIMAL(12,2) NOT NULL,
    "sell_rate" DECIMAL(12,2) NOT NULL,
    "updated_by" VARCHAR(120),
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "metal_rates_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plans" (
    "id" SERIAL NOT NULL,
    "metal_type" VARCHAR(20) NOT NULL,
    "plan_name" VARCHAR(50) NOT NULL,
    "subscription_period_value" INTEGER NOT NULL DEFAULT 1,
    "subscription_period_unit" VARCHAR(10) NOT NULL DEFAULT 'year',
    "amount_from" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "amount_to" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "quick_amounts" DECIMAL(12,2)[],
    "status" VARCHAR(20) NOT NULL DEFAULT 'unpublished',
    "created_by" VARCHAR(120),
    "updated_by" VARCHAR(120),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "digigold_customers" (
    "id" SERIAL NOT NULL,
    "customer_code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "mobile" VARCHAR(20),
    "email" VARCHAR(160),
    "billing_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "digigold_customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "digigold_orders" (
    "id" SERIAL NOT NULL,
    "order_no" VARCHAR(40) NOT NULL,
    "order_type" VARCHAR(10) NOT NULL,
    "plan_id" INTEGER,
    "plan_name" VARCHAR(120) NOT NULL,
    "metal_type" VARCHAR(10) NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "gold_rate" DECIMAL(12,2) NOT NULL,
    "gold_grams" DECIMAL(10,4) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "payment_type" VARCHAR(30) NOT NULL DEFAULT 'Upi',
    "txn_id" VARCHAR(60),
    "payment_status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "order_status" VARCHAR(20) NOT NULL DEFAULT 'unpaid',
    "sip_installment_no" INTEGER,
    "sip_total_installments" INTEGER,
    "sip_next_due_date" DATE,
    "order_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "digigold_orders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "metal_rates_metal_type_key" ON "metal_rates"("metal_type");

-- CreateIndex
CREATE INDEX "metal_rates_history_metal_type_recorded_at_idx" ON "metal_rates_history"("metal_type", "recorded_at" DESC);

-- CreateIndex
CREATE INDEX "plans_metal_type_idx" ON "plans"("metal_type");

-- CreateIndex
CREATE INDEX "plans_status_idx" ON "plans"("status");

-- CreateIndex
CREATE UNIQUE INDEX "digigold_customers_customer_code_key" ON "digigold_customers"("customer_code");

-- CreateIndex
CREATE INDEX "digigold_customers_mobile_idx" ON "digigold_customers"("mobile");

-- CreateIndex
CREATE INDEX "digigold_customers_email_idx" ON "digigold_customers"("email");

-- CreateIndex
CREATE UNIQUE INDEX "digigold_orders_order_no_key" ON "digigold_orders"("order_no");

-- CreateIndex
CREATE INDEX "digigold_orders_order_type_order_date_idx" ON "digigold_orders"("order_type", "order_date" DESC);

-- CreateIndex
CREATE INDEX "digigold_orders_customer_id_idx" ON "digigold_orders"("customer_id");

-- CreateIndex
CREATE INDEX "digigold_orders_order_no_idx" ON "digigold_orders"("order_no");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "digigold_orders" ADD CONSTRAINT "digigold_orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "digigold_customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
