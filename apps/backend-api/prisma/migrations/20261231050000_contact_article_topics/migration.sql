-- Retain old enum values and all existing submissions.
ALTER TYPE "contact_submission_topic_enum" ADD VALUE 'news_tip';
ALTER TYPE "contact_submission_topic_enum" ADD VALUE 'correction';
ALTER TYPE "contact_submission_topic_enum" ADD VALUE 'feedback';
ALTER TABLE "contact-submissions" ADD COLUMN "article_url" VARCHAR(2048);
