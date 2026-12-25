CREATE TABLE "amigo_push_notification_content" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "content" TEXT NOT NULL,
    "status" VARCHAR(1) NOT NULL DEFAULT '1',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "amigo_push_notification_content_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "amigo_push_notification_content_status_idx"
    ON "amigo_push_notification_content"("status");
