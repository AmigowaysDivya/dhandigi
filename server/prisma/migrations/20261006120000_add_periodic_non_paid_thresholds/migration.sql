ALTER TABLE "amigo_user_status_settings"
  ADD COLUMN IF NOT EXISTS "sip_daily_non_paid_period_value" INTEGER,
  ADD COLUMN IF NOT EXISTS "sip_weekly_non_paid_period_value" INTEGER,
  ADD COLUMN IF NOT EXISTS "sip_monthly_non_paid_period_value" INTEGER,
  ADD COLUMN IF NOT EXISTS "chit_daily_non_paid_period_value" INTEGER,
  ADD COLUMN IF NOT EXISTS "chit_weekly_non_paid_period_value" INTEGER,
  ADD COLUMN IF NOT EXISTS "chit_monthly_non_paid_period_value" INTEGER,
  ADD COLUMN IF NOT EXISTS "chit_flexible_non_paid_period_value" INTEGER;
