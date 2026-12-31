# Editorial image uploads

The CMS uses the same signed direct-upload flow for product and editorial images, but authorizes each kind separately. Existing stored URLs remain valid.

| Upload kind | Required permission(s), at both signing and finalization |
| --- | --- |
| `news-image` | `news.view` and `news.upload` |
| `product-image` | `products.view` and `products.update` |
| `dosage-form-icon` | `products.view` and either `products.create` or `products.update` |

Assign News & Insight → Upload images to a newsroom role with View. This does not confer any permission to publish articles, edit products or create other content. The publishing editor and administrator roles receive the grant; other roles can receive it explicitly through role management.

1. `POST /api/v1/admin/media/direct-uploads` with
   `{"kind":"news-image","fileName":"cover.png","byteSize":2048}`.
2. Send the file and returned signed fields to the returned upload URL.
3. `POST /api/v1/admin/media/direct-uploads/finalize` with
   `{"kind":"news-image","publicId":"<signed public ID>","uploadToken":"<signed token>"}`.
   Use the returned verified asset URL only after this succeeds.

The token is bound to the authenticated signing actor, upload kind, public ID and expiry. Do not persist the token in an article, and restart the upload if an older token predates the actor-binding implementation. Both cover and inline uploads retain the PNG/JPEG and size checks; actual stored bytes are verified independently of client declarations. Known invalid assets and assets that cannot be verified are cleaned up. Permission or token mismatches cannot finalize another actor's upload. Revocation prevents finalization. Cleanup of abandoned uploads that never reach finalization is a separate asset-lifecycle concern (#55).

To test locally, use disposable PostgreSQL and synthetic provider configuration as in `tests/news-media.integration.test.ts` and `tests/news-media-browser-fixture.ts`. The browser acceptance script `apps/internal-dashboard/scripts/news-media-browser-smoke.mjs` accepts `MEDIA12_TEST_PRODUCTS=0` or `1` for the current loopback-only public catalog fixture flag. The persisted CMS-controlled catalog switch remains #62; do not use the fixture flag in deployment.
