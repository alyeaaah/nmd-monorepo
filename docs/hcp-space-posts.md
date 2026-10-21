# HCP space detail and post feed

On `/dashboard/hcp/spaces`, the thumbnail and title of each space link to `/dashboard/hcp/spaces/:id`. The detail page shows the space information, post feed, latest/trending sort, links to joined spaces, and Discover Spaces navigation. Discovery filters are preserved when returning through the back button.

The feed reuses the admin post cards and attachments, with HCP-specific API calls and controls. It displays expandable captions, images above PDFs, likes, paginated comments, WhatsApp sharing, and Copy Link. HCPs cannot create/delete posts or moderate comments through these endpoints. Shared links use `/dashboard/hcp/spaces/:id?postId=<uuid>` and retain the same access rules.

## Access

All routes require an authenticated user with `spaces.view`. Like, unlike, and comment creation also require `spaces.update` and active space membership.

| Space               | Detail information                   | Read posts/comments                       | Like/comment   |
| ------------------- | ------------------------------------ | ----------------------------------------- | -------------- |
| Open                | Visible to HCPs                      | Available without joining                 | Active members |
| Request to join     | Visible to HCPs                      | Active members                            | Active members |
| Invitation only     | Visible to invited or active members | Active members after accepting invitation | Active members |
| Inactive or deleted | Unavailable (`404`)                  | Unavailable                               | Unavailable    |

Pending, rejected, or removed membership does not grant access to restricted posts. For a post assigned to multiple spaces, its content, likes, and comments are shared. Its space tags only include active spaces that the reader can access, so inaccessible private space names are not disclosed.

## API

Base path: `/api/v1/hcp/spaces`.

| Method | Path                          | Purpose                                                              |
| ------ | ----------------------------- | -------------------------------------------------------------------- |
| GET    | `/:id`                        | Space details, membership status, `canReadPosts`, and `canInteract`. |
| GET    | `/:id/posts`                  | Paginated feed for this space.                                       |
| PUT    | `/:id/posts/:postId/like`     | Idempotent like.                                                     |
| DELETE | `/:id/posts/:postId/like`     | Idempotent unlike.                                                   |
| GET    | `/:id/posts/:postId/comments` | Paginated non-deleted comments.                                      |
| POST   | `/:id/posts/:postId/comments` | Create a comment with body `{ "body": "Comment text" }`.             |

The existing `POST /:id/join` handles open-space joining, join requests, and invitation acceptance. A successful join refreshes the detail, discovery list, and feed access state.

Feed query parameters:

- `sort`: `latest` (default) or `trending`. Latest orders by creation time, then ID, descending. Trending orders by like count descending, then creation time and ID descending.
- `postId`: optional UUID for opening a shared post within the selected space.
- `page`: integer >= 1, default 1.
- `pageSize`: integer 1–30, default 10.

Comment queries accept `page` (default 1) and `pageSize` (1–100, default 20). Comment content is trimmed, required, and limited to 3,000 characters.

Feeds and comment lists return `{ data: [...], meta: { page, pageSize, total } }`, using the existing post/comment DTOs. Individual details and mutations return `{ data: ... }`. Details may remain readable while post access is locked, enabling the appropriate joining or invitation action.

Errors: `400` for invalid IDs/query/comment input, `401` for missing/invalid authentication, `403` for missing permissions or membership, and `404` for unavailable spaces or a post that is deleted or not assigned to that space. Direct comment and like URLs repeat space/post access checks.

No database migration is required: these endpoints use the existing Spaces, memberships, and post tables.

## Verification

`pnpm --filter backend-api test:posts:integration` runs both admin and HCP post integration suites. Configure a disposable localhost database, migrate and seed it, and set `DATABASE_URL` before running the command. The suites refuse non-localhost database hosts.
