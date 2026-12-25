ALTER TABLE "amigo_kyc_settings"
  DROP COLUMN IF EXISTS "aadhaar_kyc_mode",
  DROP COLUMN IF EXISTS "pan_kyc_mode",
  DROP COLUMN IF EXISTS "bank_kyc_mode";
