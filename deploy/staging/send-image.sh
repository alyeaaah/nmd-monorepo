#!/usr/bin/env bash
set -euo pipefail
umask 077
test "$GITHUB_REF" = refs/heads/staging
test "$GITHUB_REPOSITORY" = alyeaaah/nmd-monorepo
[[ "$GITHUB_SHA" =~ ^[0-9a-f]{40}$ ]]
[[ "$VPS_HOST" =~ ^[A-Za-z0-9.-]+$ ]]
[[ "$VPS_USER" =~ ^[a-z_][a-z0-9_-]*$ ]]
for name in VPS_ENV_BACKEND_API VPS_HOST VPS_KNOWN_HOSTS VPS_SSH_KEY VPS_USER; do
  if [[ -z "${!name}" ]]; then printf 'Missing staging secret %s\n' "$name" >&2; exit 1; fi
done
# Skip stale queued builds; ship only the current staging ref.
tip=$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/staging" --jq .object.sha)
if [[ "$tip" != "$GITHUB_SHA" ]]; then echo "Staging advanced; skipping superseded image."; exit 0; fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
printf '%s\n' "$VPS_SSH_KEY" > "$work/key"
printf '%s\n' "$VPS_KNOWN_HOSTS" > "$work/known_hosts"
chmod 600 "$work/key" "$work/known_hosts"
printf '%s' "$VPS_ENV_BACKEND_API" | tr -d '\r\n' > "$work/env.b64"
test "$(wc -c < "$work/env.b64")" -le 48000
# Do not decode, print, or interpolate the environment on the runner.
docker save "nmdc-backend:$GITHUB_SHA" | gzip -1 > "$work/image.tar.gz"
bytes=$(wc -c < "$work/image.tar.gz" | tr -d '[:space:]')
test "$bytes" -le 536870912
digest=$(sha256sum "$work/image.tar.gz" | cut -d ' ' -f 1)
# A bounded header plus compressed archive is read by a fixed, host-owned receiver.
# Never pass credentials as SSH command-line arguments.
{
  printf 'NMDC-STAGING-V1\n%s\n%s\n%s\n' "$GITHUB_SHA" "$bytes" "$digest"
  cat "$work/env.b64"; printf '\n'
  cat "$work/image.tar.gz"
} | ssh -T -i "$work/key" -o IdentitiesOnly=yes -o BatchMode=yes \
  -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$work/known_hosts" \
  -o GlobalKnownHostsFile=/dev/null -o ConnectTimeout=20 -o ServerAliveInterval=15 \
  -o ServerAliveCountMax=3 "$VPS_USER@$VPS_HOST" deploy-nmdc-staging
