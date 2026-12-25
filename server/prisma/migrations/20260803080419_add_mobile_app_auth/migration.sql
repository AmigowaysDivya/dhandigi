-- CreateEnum
CREATE TYPE "OtpPurpose" AS ENUM ('REGISTER', 'LOGIN', 'RESET_MPIN');

CREATE TABLE "app_users" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "country_code" VARCHAR(5) NOT NULL DEFAULT '+91',
    "mobile" VARCHAR(15) NOT NULL,
    "email" VARCHAR(160),
    "referral_code" VARCHAR(30),
    "mpin_hash" TEXT,
    "is_mobile_verified" BOOLEAN NOT NULL DEFAULT false,
    "is_mpin_set" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_otps" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "mobile" VARCHAR(15) NOT NULL,
    "otp" VARCHAR(6) NOT NULL,
    "purpose" "OtpPurpose" NOT NULL DEFAULT 'REGISTER',
    "is_used" BOOLEAN NOT NULL DEFAULT false,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_otps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "app_users_mobile_key" ON "app_users"("mobile");

-- CreateIndex
CREATE UNIQUE INDEX "app_users_email_key" ON "app_users"("email");

-- CreateIndex
CREATE INDEX "app_otps_mobile_purpose_idx" ON "app_otps"("mobile", "purpose");

-- AddForeignKey
ALTER TABLE "app_otps" ADD CONSTRAINT "app_otps_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
