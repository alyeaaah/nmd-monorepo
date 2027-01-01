#!/bin/sh
set -eu
[ "${SSH_ORIGINAL_COMMAND:-}" = deploy-nmdc-staging ] || {
  echo "Only NMDC staging deployment is allowed." >&2
  exit 1
}
exec /usr/bin/sudo -n /usr/local/sbin/nmdc-staging-receive
