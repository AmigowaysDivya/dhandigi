CREATE TABLE "amigo_bulk_notification_campaigns" (
  "id" SERIAL NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "status" VARCHAR(32) NOT NULL DEFAULT 'WAITING_APPROVAL',
  "scheduled_at" TIMESTAMP(3),
  "batch_size" INTEGER NOT NULL DEFAULT 1000,
  "created_by" VARCHAR(255),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "amigo_bulk_notification_campaigns_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "amigo_bulk_notification_templates" (
  "id" SERIAL NOT NULL,
  "campaign_id" INTEGER NOT NULL,
  "channel" VARCHAR(32) NOT NULL,
  "template_name" VARCHAR(255) NOT NULL,
  "template_message" TEXT,
  "template_subject" VARCHAR(255),
  "template_image" BYTEA,
  "template_image_mime_type" VARCHAR(100),
  "template_image_name" VARCHAR(255),
  "provider_template_id" VARCHAR(255),
  "approval_status" VARCHAR(32) NOT NULL DEFAULT 'PENDING',
  "status" VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "amigo_bulk_notification_templates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "amigo_bulk_notification_deliveries" (
  "id" SERIAL NOT NULL,
  "campaign_id" INTEGER NOT NULL,
  "template_id" INTEGER NOT NULL,
  "recipient_user_id" INTEGER,
  "recipient_name" VARCHAR(255),
  "mobile_number" VARCHAR(30),
  "email" VARCHAR(255),
  "variables" JSONB,
  "status" VARCHAR(32) NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "next_attempt_at" TIMESTAMP(3),
  "sent_at" TIMESTAMP(3),
  "last_error" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "amigo_bulk_notification_deliveries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "amigo_bulk_notification_templates_campaign_id_channel_key"
  ON "amigo_bulk_notification_templates"("campaign_id", "channel");
CREATE INDEX "amigo_bulk_notification_campaigns_status_scheduled_at_idx"
  ON "amigo_bulk_notification_campaigns"("status", "scheduled_at");
CREATE INDEX "amigo_bulk_notification_templates_channel_approval_status_idx"
  ON "amigo_bulk_notification_templates"("channel", "approval_status");
CREATE INDEX "amigo_bulk_notification_deliveries_status_next_attempt_at_id_idx"
  ON "amigo_bulk_notification_deliveries"("status", "scheduled_at", "next_attempt_at", "id");
CREATE INDEX "amigo_bulk_notification_deliveries_campaign_id_status_idx"
  ON "amigo_bulk_notification_deliveries"("campaign_id", "status");

ALTER TABLE "amigo_bulk_notification_templates"
  ADD CONSTRAINT "amigo_bulk_notification_templates_campaign_id_fkey"
  FOREIGN KEY ("campaign_id") REFERENCES "amigo_bulk_notification_campaigns"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "amigo_bulk_notification_deliveries"
  ADD CONSTRAINT "amigo_bulk_notification_deliveries_campaign_id_fkey"
  FOREIGN KEY ("campaign_id") REFERENCES "amigo_bulk_notification_campaigns"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "amigo_bulk_notification_deliveries"
  ADD CONSTRAINT "amigo_bulk_notification_deliveries_template_id_fkey"
  FOREIGN KEY ("template_id") REFERENCES "amigo_bulk_notification_templates"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
