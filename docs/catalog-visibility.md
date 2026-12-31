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

**Release gate:** #64 adds direct catalog API hidden-state enforcement, and #67 integrated validation. Existing catalog APIs and authenticated legacy feed are not blocked by this settings change alone. This does not authorize public rollout or live database changes.
