CREATE TYPE "contact_submission_topic_enum" AS ENUM ('business', 'distribution', 'partnership', 'other');

CREATE TABLE "contact-submissions" (
  "id" BIGSERIAL PRIMARY KEY,
  "full_name" VARCHAR(160) NOT NULL,
  "organization" VARCHAR(255),
  "topic" "contact_submission_topic_enum" NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "message" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "idx_contact_submissions_topic" ON "contact-submissions"("topic");
CREATE INDEX "idx_contact_submissions_created_at" ON "contact-submissions"("created_at");
