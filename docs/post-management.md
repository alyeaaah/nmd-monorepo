# Post Management

The internal admin dashboard exposes Post Management at `/dashboard/posts`, under Spaces → Post Management. Posts can belong to multiple spaces through `space_post_spaces`. Content, attachments, likes, and comments belong to the post and are shared across its spaces.

## Database rollout

Run the normal migration deployment with the target database configured:

```sh
pnpm migration:run
```

Migration `20261021000000_add_space_posts` creates `space_posts`, `space_post_spaces`, `space_post_attachments`, `space_post_likes`, and `space_post_comments`. It also adds `post_management.view/create/update/delete` permissions and grants them to the existing admin and superadmin roles. Custom staff roles can receive these permissions through Role Management. HCP permissions do not grant access to these admin endpoints.

Generate the Prisma client when building the backend (`pnpm --filter backend-api build` does this automatically). Refresh the admin session after migration to receive the new permissions.

## Behavior and API

All endpoints below are under `/api/v1/admin/posts` and require `post_management.view`:

| Method       | Path                       | Additional permission    | Purpose                                                                            |
| ------------ | -------------------------- | ------------------------ | ---------------------------------------------------------------------------------- |
| GET          | `/`                        | —                        | Paginated feed; `q`, `spaceId`, `postId`, `from`, `to`, `page`, `pageSize` filters |
| GET          | `/spaces`                  | —                        | Searchable, paginated active-space choices                                         |
| POST         | `/`                        | `post_management.create` | Create a post with one or more active spaces                                       |
| DELETE       | `/:id`                     | `post_management.delete` | Soft-delete a post across all spaces                                               |
| PUT / DELETE | `/:id/like`                | `post_management.update` | Idempotently like / unlike                                                         |
| GET          | `/:id/comments`            | —                        | Paginated non-deleted comments                                                     |
| POST         | `/:id/comments`            | `post_management.update` | Add a comment                                                                      |
| DELETE       | `/:id/comments/:commentId` | `post_management.delete` | Soft-delete a comment and record its moderator                                     |

Attachments reuse `POST /api/v1/admin/media/medical-attachments`; post creators are authorized on this existing endpoint. The form accepts PNG, JPEG, and PDF, with at most 20 files and 5 MB per file. The upload endpoint validates file bytes; post input validation rejects unsupported attachment categories and MIME types. The database stores file metadata and storage URLs, while the files remain in the existing storage service.

Images are displayed above PDFs in both the form and feed, preserving selection order within each category. Removing an attachment from the form removes its reference from the post. Uploading a file and then cancelling the form does not delete the uploaded storage object, matching the existing upload workflow.

Copy Link creates `/dashboard/posts?postId=<uuid>`. Viewing the link still requires admin permissions. Posts are attributed to the authenticated author, using their current name and avatar.

## Validation

```sh
pnpm --filter backend-api test
pnpm --filter internal-dashboard test
pnpm --filter backend-api build
pnpm --filter internal-dashboard build
```

For database integration checks, first migrate and seed a **disposable localhost PostgreSQL database**, then set `DATABASE_URL` to that database and run:

```sh
pnpm --filter backend-api test:posts:integration
```

The integration suite refuses non-localhost database hosts. It verifies multi-space persistence, filters, permissions, byte-validated uploads using a mocked storage adapter, idempotent likes, comment moderation, and soft deletion. Cloudinary itself is not contacted by this suite.
