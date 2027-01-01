# Protected Vercel staging frontend deployment

The two **staging-only** Vercel projects use Hobby for private, noncommercial
testing. They are not the production projects. Backend stays on SUMO staging
in a container. Keep the existing public hostname and Cloudflare Access human
OTP gate. Production and `main` are untouched. No resources are created by
this source change.

## Scope and routing

Keep the current staging Tunnel CNAME/18080 Caddy origin as rollback until
protected hosted deployment and explicit cutover approval. The **target**
architecture sends the public hostname through Cloudflare Access directly to
Vercel (no VPS bandwidth for FE), and uses Vercel CDN-native external routes
for the protected origins. The address bar remains staging.nmdc-feed.id.

- `/api/v1/*` for the browser allowlisted API route families (`auth`, `admin`,
  `permissions`, `roles`, `users`, `public`) routes only to the pinned
  `https://staging-api-browser.nmdc-feed.id` service-auth origin. Its
  separate Access **Service Auth** token, JWT audience and dedicated
  loopback listener allow only these paths and GET/HEAD/POST/PUT/PATCH/DELETE/
  OPTIONS. Explicitly deny `/api/v1/internal/*`, the retired/open product
  feed, unrelated routes, encoded path separators, traversal and other verbs.
  Preserve the application's Cookie, Authorization, Origin, Content-Type,
  query, multipart body and response Set-Cookie. Caddy removes service-token
  headers, frontend bypass credentials/Access cookies and attacker-supplied
  forwarding headers before Express. Keep the API origin itself non-public.
  Keep application auth, CSRF and rate-limiter enabled, and avoid trusting
  browser-supplied IP headers. Use a conservative trusted edge IP if the
  original client address cannot be independently authenticated.
- `/dashboard` and `/dashboard/*` route to the protected CMS project's exact
  verified alias `https://nmdc-staging-cms.vercel.app`. Preserve the prefix
  and URL query; Vite base and existing SPA rewrites handle assets/deep links.
  CMS is static: its upstream does not need browser cookies/Authorization.
  Manifest icons and start URL stay under the dashboard prefix.
- Reader/auth pages and Next assets stay on Next; `/api/revalidate` stays
  on Next and is **not** rewritten. Backend health probes remain local to
  its deployment/operator path rather than widening the browser API.
- Keep Vercel All Deployments Protection on both projects. Native Vercel
  routes use runtime env references for header transforms (not literals);
  the CMS bypass header is separate from the browser API Access credentials.
  No bypass-cookie request or query parameters: delete them before each
  upstream hop. No private API caching: force private/no-store at the CDN
  route and backend proxy. Browser URL/query/body are never allowed to choose
  any upstream hostname.

To cut over the public hostname directly through Cloudflare:

1. Attach only `staging.nmdc-feed.id` to the public Vercel staging project.
   Verify the Vercel-recommended DNS target and a publicly trusted origin TLS
   cert; use Cloudflare Full (strict). Follow Vercel's narrow certificate
   validation paths (ACME and `/.well-known/vercel/*`), never make the app
   public, never switch to DNS-only, and do not modify the apex/main domains.
2. Keep the existing Access app owner-only OTP. With approval, set a
   Cloudflare request-header Transform Rule scoped to
   `http.host eq "staging.nmdc-feed.id"` that replaces
   `x-vercel-protection-bypass` with a dedicated public-project bypass
   credential and **removes** caller `x-vercel-set-bypass-cookie`. Restrict
   rule editor access because its header value is readable by authorized
   Cloudflare rule administrators. Do not expose it in client code/URLs/logs.
   A separate exact-host URL Rewrite Rule removes both reserved query
   parameters with `remove_query_args(http.request.uri.query,
   "x-vercel-set-bypass-cookie","x-vercel-protection-bypass")`; test encoded,
   duplicate and case variants. Reject any way to request a bypass cookie.
3. Verify no unauthenticated direct Vercel generated/custom hostname access
   (including direct Host/SNI); browser receives no Vercel bypass cookies.
   If the certificate or secret sanitization cannot be safely established,
   stop before the DNS switch. A thin Access-protected Cloudflare Worker
   solely forwarding to the Vercel origin with a bound secret is a separately
   authorized fallback, not an API route replacement. No such Worker is
   created here.
4. Change only the exact staging proxied CNAME after protected frontend,
   service and certificate checks. Keep the old tunnel CNAME/route as a
   rollback plan. Disable Cloudflare shared caching for staging initially.

Vercel's native external rewrite is used instead of a Next function or
Routing Middleware because Hobby function requests have a 4.5 MB payload
limit and the current backend accepts 5 MiB files plus multipart overhead.
The external proxied request timeout is 120 seconds. Verify a synthetic
valid 5 MiB upload and over-limit rejection in the actual protected hosted
environment; no claim of hosted upload success is made by these config
tests. If native routing cannot pass the existing payload safely, stop
and choose a direct-upload design or explicitly approve a reduced limit.

Official references: [external rewrites](https://vercel.com/docs/routing/rewrites),
[route env transforms](https://vercel.com/docs/project-configuration/vercel-json#using-environment-variables-in-routes),
[reverse proxy/TLS](https://vercel.com/docs/security/reverse-proxy),
[automation bypass](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation),
[Cloudflare transforms](https://developers.cloudflare.com/rules/transform/),
[Access service auth](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/).

Next server/build fetches require a separate service-only Access application
on `staging-api-internal.nmdc-feed.id`. Require that app's exact JWT audience
at its tunnel origin, and route it to a distinct loopback listener enforcing
GET-only public news/category/catalog/product read paths. Deny all other paths,
methods, cookies and browser credentials; do not reuse the owner OTP policy,
or create an unauthenticated fallback. Service token expires and must be
rotated independently. No Access or Vercel secret is in source or browser JS.

## Vercel configuration (only these two staging projects)

- Project public: Next.js root `apps/public-site`; CMS: Vite root
  `apps/internal-dashboard`; include monorepo workspace files, Node 24,
  repository-pinned pnpm 9.9.0; retain Vite SPA rewrites. Verify builds and
  install commands use the workspace lockfile.
- Keep All Deployments Authentication active. Set **production branch of
  these staging-only projects** to `staging`. Never choose `main` or
  `develop`. Set the project-scoped Ignored Build Step (not repo-wide):
  `if [ "$VERCEL_GIT_COMMIT_REF" = staging ] && [ "${NMDC_STAGING_DEPLOY_ENABLED:-false}" = true ]; then exit 1; else exit 0; fi`.
  Verify it before linking or enabling Git. An ignored build exits zero;
  default `NMDC_STAGING_DEPLOY_ENABLED=false`. Keep auto deployment disabled
  until all credentials and protected routes are verified. Future staging
  promotion is manual by owner; no PR on develop should trigger deployments.
- Vercel's "Production" environment on these staging-only projects is their
  staging deployment, not main. Public site browser vars
  `NEXT_PUBLIC_PUBLIC_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_DASHBOARD_URL`
  and CMS vars `VITE_PUBLIC_URL`, `VITE_API_URL`, `VITE_DASHBOARD_URL` all
  use `https://staging.nmdc-feed.id`.
- Public Next project: `NMDC_EDGE_ROUTING=true`,
  `API_UPSTREAM_URL=https://staging-api-internal.nmdc-feed.id`;
  sensitive server-only `NMDC_CF_ACCESS_CLIENT_ID`,
  `NMDC_CF_ACCESS_CLIENT_SECRET`, `REVALIDATE_SECRET`. Direct staging also
  requires `NMDC_VERCEL_BROWSER_PROXY=true` and sensitive distinct
  `NMDC_BROWSER_CF_ACCESS_CLIENT_ID`, `NMDC_BROWSER_CF_ACCESS_CLIENT_SECRET`,
  `NMDC_CMS_VERCEL_BYPASS_SECRET`. Verify the actual fixed aliases before
  enabling the flag; no credentials are committed. Configure actual
  staging Google/CAPTCHA settings; synthetic credentials only for private
  smoke where those features are disabled, never for production.
- Backend runtime: preserve `PUBLIC_SITE_URL=https://staging.nmdc-feed.id`;
  set `REVALIDATE_UPSTREAM_URL=https://nmdc-staging-public.vercel.app` **only
  after verifying that exact stable project alias**. If alias differs, review
  the code pin instead of loosening to arbitrary hosts. Supply a separate
  `REVALIDATE_VERCEL_BYPASS_SECRET` and matching Next `REVALIDATE_SECRET`
  using secure secret settings. Keep the same five existing GitHub secret
  names; backend env stays in the secured existing encoded staging env. The
  server sends secrets only to the pinned HTTPS origin with redirects disabled.

## Safe promotion and evidence

1. Review/merge the source PR to develop. Owner explicitly decides when to
   promote develop to staging. Do not change main.
2. Verify project Git access, staging branch gate, environment configuration,
   protected deployment aliases, and service-auth token/path denies.
3. Deploy only the approved staging commits, verify frontend builds and
   private upstream health, then apply the approved Cloudflare CNAME cutover
   with the previous tunnel/Caddy configuration available for rollback.
4. Verify external no-auth requests redirect to Cloudflare Access for public
   pages, CMS and API; authorized browser can visit reader and CMS, load
   static assets and call same-origin API after OTP without prompting again.
   Verify application authentication/authorization separately. Direct Vercel
   aliases and direct origin deny anonymous access; service host denies
   missing/wrong token, admin/internal paths on the SSR-only origin and
   internal/open/non-browser paths on the browser API origin. Verify CSRF,
   login/logout, session rotation, a valid 5 MiB multipart upload and
   oversize rejection, no-cache behavior and two users cannot see private
   cached responses, no bypass header/query/cookie in browser data, redirects
   never leak upstream host. Verify SSR data and warmed cache
   revalidation through the exact protected endpoint; intentionally denied
   redirects, no secrets in client response, no unexpected public routes.
5. If any gate fails, keep or restore maintenance and old Caddy routing; do
   not expose the backend or disable protection. Full hosted rehearsal remains
   separately tracked on #24.

## Local verification

Run root type-check; public-site tests with Node's react-server condition
and repo tsx runner; backend public-cache-refresh tests with synthetic env;
Next and Vite builds with local mock settings. No real network request is
required for the server-auth tests. Staging config pin tests use synthetic
values without making requests to the staging host. Run
`node --test apps/public-site/tests/vercelBrowserProxy.test.ts` from repo root
for static route assertions; actual routing, origin protection and uploads
require the separate hosted #24 rehearsal.

### Author archives (#87) — staging promotion prerequisite

Before promoting this task, extend only the existing private SSR service-auth
Caddy listener GET/HEAD allowlist with the exact family
`^/api/v1/public/news/authors(?:/[a-z0-9]+(?:-[a-z0-9]+)*(?:/profile)?)?$`.
Keep the pinned host, Access JWT audience, method restriction, encoded-path
rejection, and default deny intact. Retest active, unknown and deactivated
profiles, sitemap, and forbidden admin/write methods. Do not widen the human
OTP or browser API policy. This PR does not modify live Caddy or staging.

### Topic archives (#92) — staging promotion prerequisite

Extend only the existing private SSR service-auth Caddy listener GET/HEAD
allowlist with `^/api/v1/public/news/topics(?:/(?:[a-z0-9]+(?:-[a-z0-9]+)*|eligibility/check))?$`.
The eligibility check accepts at most ten exact validated slugs. This is a
public-only no-store read family. Keep exact host, JWT audience, method/path
validation and default deny; retest archive and denied write/internal paths.
Do not change Access OTP or live Caddy with this code PR.
