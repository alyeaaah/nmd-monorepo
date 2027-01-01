# Protected Vercel staging frontend deployment

The two **staging-only** Vercel projects use Hobby for private, noncommercial
testing. They are not the production projects. Backend stays on SUMO staging
in a container. Keep the existing public hostname and Cloudflare Access human
OTP gate. Production and `main` are untouched. No resources are created by
this source change.

## Scope and routing

Retain the staging Cloudflare Tunnel CNAME and required Access JWT validation
at the tunnel origin. Caddy is the existing private ingress, so DNS need not
and must not be switched prematurely to a Vercel alias:

- `/api`, `/api/health`, `/api/v1` and `/api/v1/*` remain on the private
  backend. Preserve the browser session/CSRF origin; do not send Vercel bypass
  credentials to Express.
- `/dashboard` and `/dashboard/*` go to the protected CMS Vercel project.
  The existing Vite base path and Vercel SPA routes handle assets and direct
  navigation.
- All reader and auth pages (including Next assets) go to the protected public
  Next project. `/api/revalidate` is a Next route, never an Express route.
- Use exact verified project HTTPS hosts with their own Host and TLS SNI. Inject
  a separately scoped Vercel automation credential at the server proxy only.
  Remove client-supplied bypass/CF headers; neither frontend needs to receive
  the browser's session cookie or Access JWT for server rendering. Strip Cookie,
  Authorization, CF-Access headers and upstream bypass cookies on frontend
  hops; retain application cookies on API hops. Do not use bypass query params
  or set a bypass cookie. Keep Vercel All Deployments Protection: verify an
  anonymous request to every direct alias is denied.
- Keep direct-origin maintenance refusal. Do not add a public Vercel domain
  exception or weaken Access.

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
  `NMDC_CF_ACCESS_CLIENT_SECRET`, `REVALIDATE_SECRET`. Configure actual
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
   private upstream health, then apply the Caddy path split atomically with
   the previous configuration available for rollback.
4. Verify external no-auth requests redirect to Cloudflare Access for public
   pages, CMS and API; authorized browser can visit reader and CMS, load
   static assets and call same-origin API after OTP without prompting again.
   Verify application authentication/authorization separately. Direct Vercel
   aliases and direct origin deny anonymous access; service host denies
   missing/wrong token and non-public routes. Verify SSR data and warmed cache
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
values without making requests to the staging host.
