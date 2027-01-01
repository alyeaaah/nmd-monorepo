# Staging backend deployment (#174)

Every push to staging (including a merge) builds the backend image for the exact commit on a GitHub-hosted runner, performs backend unit and deployment protocol tests, and delivers the gzip Docker archive plus encoded runtime environment via SSH. Superseded queued commits are skipped. Manual dispatch is available for staging only; main validation is unchanged. No registry credentials are needed.

## GitHub Environment: staging

Set only these deployment secrets. Do not print them, commit a decoded env, or use production values:

- `VPS_ENV_BACKEND_API`: one-line base64 of the **staging runtime-only** env file. Base64 is encoding, not encryption; GitHub encrypts the secret at rest. Use raw `KEY=VALUE` lines, no quoted or multiline values.
- `VPS_HOST`: hostname/IP of the 2 GB staging server only.
- `VPS_KNOWN_HOSTS`: pinned host public key, obtained over the existing trusted server connection (never from an unverified first-use scan).
- `VPS_SSH_KEY`: a dedicated, revocable GitHub deploy private key; never reuse an administrator key.
- `VPS_USER`: restricted deploy user.

Restrict the Environment to the `staging` branch. Do not configure reviewer gates that turn this automatic deployment into a manual one unless desired. **Do not put migration-owner credentials in this automatic deployment Environment.** The existing migration workflow is manual; use the host operator procedure (or a separately protected migration environment in a later reviewed change). The receiver rejects any discrepancy in the actual migration ledger. Run the #24 guarded migration + backup/restore process before retrying when schema changes.

## Host installation (owner-authorized operator, once)

Install `receive.py` as root-owned executable `/usr/local/sbin/nmdc-staging-receive` and `ssh-entrypoint.sh` as root-owned executable `/usr/local/bin/nmdc-staging-ssh`. Never install these from the CI SSH session. Use a dedicated locked-password normal user with no groups providing Docker/root access. Its authorized key must have `restrict,command="/usr/local/bin/nmdc-staging-ssh"`. Limit sudo to the receiver with **no arguments**. No shell login or forwarding; root-owned SSH config and receiver are not writable by the deploy account.

Prepare root-owned private `/opt/nmdc-staging-deploy` with this directory's compose.yaml, verified Supabase CA (readable by container UID 1000), root-owned mode-0600 target.json containing verified hostname, pooler, project_ref, operator_dir, migration_secrets path and operator_image (host-specific, never commit it), existing exact staging runtime.env (0600), and image.env (0600, `NMDC_IMAGE=<currently running exact tag>`). The previous local container's image and env must agree before first deployment. Install only on the dedicated staging host; keep the existing Caddy route and Hermes unchanged. The trusted read-only ledger adapter uses the already-installed staging migration operator and credentials, not the candidate image. New candidate gets only runtime env; no owner password or Docker socket.

Deploy uses a bounded byte protocol, validates archive SHA-256 and image config ID and exact commit label, checks the real migration ledger before replacing anything, uses a frozen non-root/loopback-only Compose definition, checks the exact container image and both health and DB-backed catalog endpoint, and restores the previous image **and matching env** on failure. Writes are serialized on both GitHub and the host. The private rollback files must not be copied to GitHub or exposed to the deploy login. No automatic image garbage collection; monitor storage and retain rollback image. Change the fixed receiver via separate owner-reviewed host update, not through CI.

## Verification and limits

- Run `python3 -m unittest discover -s deploy/staging -p 'test_*.py'`, `bash -n deploy/staging/send-image.sh` and `sh -n deploy/staging/ssh-entrypoint.sh`.
- Build `docker build --platform linux/amd64 --build-arg REVISION=<full sha> -f apps/backend-api/Dockerfile -t nmdc-backend:<full sha> .`. Build receives no deployment credentials.
- The first owner-approved staging merge triggers the real workflow. Check exact running image ID/revision, container healthy, both localhost routes HTTP 200, previous image/env retained, and Hermes unaffected. Rollback unit simulation is not a hosted rollback rehearsal.
- Staging API remains loopback only. The separate Access/Tunnel + private Caddy listener is not controlled by deployment; no public exposure while real staging SMTP/media/CAPTCHA/site configuration is incomplete. #98 AI stays disabled. This workflow concerns staging only, never deploys production or modifies the public DNS.
- When protected frontend is added, keep browser-facing PUBLIC_SITE_URL at the staging HTTPS hostname, and use a private server-side revalidation upstream for Next cache refresh; don't point auth/email links at localhost. GitHub health checks stay on SSH loopback, no Access service-token secret.

### Protected Vercel revalidation

The staging runtime environment may include the paired `REVALIDATE_UPSTREAM_URL=https://nmdc-staging-public.vercel.app` and `REVALIDATE_VERCEL_BYPASS_SECRET` (32–128 URL-safe ASCII characters). Neither key is required for the previous non-Vercel path; supplying only one, an empty value, or another URL is rejected. Keep the existing `REVALIDATE_SECRET` and public staging URL; do not pass the bypass token to the browser. The owner-authorized host operator must review this receiver source, retain the previous host executable, install the exact reviewed root-owned replacement atomically, and verify its SHA-256 before retrying deployment. Do not modify the allowlist via CI, copy secrets to logs, or add a general wildcard.
