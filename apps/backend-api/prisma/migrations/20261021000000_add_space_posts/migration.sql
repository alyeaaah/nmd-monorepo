-- CreateEnum
CREATE TYPE "space_post_attachment_type_enum" AS ENUM ('IMAGE', 'PDF');

-- CreateTable
CREATE TABLE "space_posts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "title" VARCHAR(255) NOT NULL,
    "caption" TEXT NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "space_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "space_post_spaces" (
    "post_id" UUID NOT NULL,
    "space_id" UUID NOT NULL,

    CONSTRAINT "space_post_spaces_pkey" PRIMARY KEY ("post_id","space_id")
);

-- CreateTable
CREATE TABLE "space_post_attachments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "post_id" UUID NOT NULL,
    "type" "space_post_attachment_type_enum" NOT NULL,
    "url" TEXT NOT NULL,
    "public_id" VARCHAR(255),
    "file_name" TEXT NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "space_post_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "space_post_likes" (
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "space_post_likes_pkey" PRIMARY KEY ("post_id","user_id")
);

-- CreateTable
CREATE TABLE "space_post_comments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "post_id" UUID NOT NULL,
    "user_id" UUID,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by" UUID,

    CONSTRAINT "space_post_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_space_posts_feed" ON "space_posts"("deleted_at", "created_at", "id");

-- CreateIndex
CREATE INDEX "idx_space_posts_author" ON "space_posts"("created_by");

-- CreateIndex
CREATE INDEX "idx_space_post_spaces_space" ON "space_post_spaces"("space_id", "post_id");

-- CreateIndex
CREATE INDEX "idx_space_post_attachments_post" ON "space_post_attachments"("post_id", "sort_order");

-- CreateIndex
CREATE INDEX "idx_space_post_likes_user" ON "space_post_likes"("user_id");

-- CreateIndex
CREATE INDEX "idx_space_post_comments_post" ON "space_post_comments"("post_id", "deleted_at", "created_at", "id");

-- CreateIndex
CREATE INDEX "idx_space_post_comments_author" ON "space_post_comments"("user_id");

-- CreateIndex
CREATE INDEX "idx_space_post_comments_deleted_by" ON "space_post_comments"("deleted_by");

-- AddForeignKey
ALTER TABLE "space_posts" ADD CONSTRAINT "space_posts_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space_post_spaces" ADD CONSTRAINT "space_post_spaces_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "space_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space_post_spaces" ADD CONSTRAINT "space_post_spaces_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space_post_attachments" ADD CONSTRAINT "space_post_attachments_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "space_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space_post_likes" ADD CONSTRAINT "space_post_likes_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "space_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space_post_likes" ADD CONSTRAINT "space_post_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space_post_comments" ADD CONSTRAINT "space_post_comments_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "space_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space_post_comments" ADD CONSTRAINT "space_post_comments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "space_post_comments" ADD CONSTRAINT "space_post_comments_deleted_by_fkey" FOREIGN KEY ("deleted_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "space_post_attachments" ADD CONSTRAINT "space_post_attachment_size" CHECK ("size_bytes" > 0 AND "size_bytes" <= 5242880);
ALTER TABLE "space_post_attachments" ADD CONSTRAINT "space_post_attachment_order" CHECK ("sort_order" >= 0);
ALTER TABLE "space_post_attachments" ADD CONSTRAINT "space_post_attachment_mime" CHECK (("type" = 'PDF' AND "mime_type" = 'application/pdf') OR ("type" = 'IMAGE' AND "mime_type" IN ('image/png', 'image/jpeg')));

INSERT INTO "permissions" ("code", "resource", "action") VALUES
  ('post_management.view', 'post_management', 'view'),
  ('post_management.create', 'post_management', 'create'),
  ('post_management.update', 'post_management', 'update'),
  ('post_management.delete', 'post_management', 'delete')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_code")
SELECT r."id", p."code" FROM "roles" r CROSS JOIN "permissions" p
WHERE r."name" IN ('admin', 'superadmin') AND p."resource" = 'post_management'
ON CONFLICT ("role_id", "permission_code") DO NOTHING;
