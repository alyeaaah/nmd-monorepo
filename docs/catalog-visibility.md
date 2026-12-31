# Persistent catalog visibility (#62)

The `catalog_settings` singleton is inserted with `show_products=false` by migration. Seed does not reset it. Only the private API role can SELECT and UPDATE that column; public database clients cannot access it. Missing row/error is not an authoritative "visible" result.

The public site reads `GET /api/v1/public/catalog-settings` on request (no-store, bounded timeout), sharing the result across server components. On non-200, invalid shape or other failure it hides catalog navigation, homepage products, routes/metadata and sitemap product URLs while retaining tagged news reads. Previously loaded tabs need a new page request/reload to observe a change; this does not promise immediate deletion of content already delivered to a browser. No static production override.

NMDC CMS → Admin Management → Site settings → **Show products**. Only an active administrator or superadmin with a verified interactive session can read the administrative setting or write it. Confirm inventory before enabling. Direct API example (use existing authenticated browser cookie and trusted Origin; placeholders only):

```http
GET /api/v1/public/catalog-settings
HTTP/1.1 200 OK
Cache-Control: no-store

{"data":{"showProducts":false}}
```

```http
PUT /api/v1/admin/catalog-settings
Content-Type: application/json
Origin: https://<trusted-dashboard-origin>
Cookie: dx_session=<interactive-admin-session>

{"showProducts":true}
```

Returns the persisted value and `publicCacheRefresh` (`revalidated`, `failed`, or `not_configured`). A refresh failure is reported separately from the committed database change; retry the same setting after fixing revalidation configuration. The setting remains available even while hidden, and dashboard setting/product/category queries refresh after save. Invalid shape or non-admin write is rejected; no optimistic state.

## API enforcement (#64)
Public products/list/latest/detail/category, administrative product/category/dosage
paths, authenticated legacy feed and product-specific upload/sign/finalize
all check the persisted value on each request. OFF, missing or unreadable
setting returns HTTP 404, `{"error":"Catalog unavailable","code":"CATALOG_UNAVAILABLE"}`, with `Cache-Control: no-store`. Protected endpoints still
authenticate and authorize before the setting gate. News, editorial media
registry/news-image operations and administrator settings are independent.

DB-only catalog mutations also take a compatible shared lock on the setting
row within the same transaction, before catalog reads/writes. OFF waits for
already-admitted DB mutations; a subsequent mutation cannot commit with OFF.
No storage call is held under this DB lock. Multipart rechecks after parsing;
direct product/dosage signing and finalizing are checked independently before
provider work. A read or provider operation already admitted while ON can finish
in-flight; subsequent requests check the persisted value again. existing signed provider requests obey provider expiry, and known
image URLs or already-downloaded bytes are not revoked by this setting.
Do not delete stored assets merely because visibility changed. Retrying after
ON requires valid existing permissions and upload token.

The setting update attempts immediate product-tag invalidation. If revalidation
fails, new public requests still check OFF and direct catalog API responses
are never cacheable; the warning provides a recovery signal. Previously
delivered pages or bytes are outside this guarantee.

**Release gate:** the maintainer confirmed no external consumers and agreed
planned retirement in [the feed inventory](open-product-list.md#consumer-inventory-and-release-decision).
Current authenticated feed remains gated while awaiting separate versioned
removal/release review. CMS/product navigation adaptation #63/#65/#66 and
integrated #67 are separate prerequisites for rollout.
No authorization for public rollout or live database changes.
