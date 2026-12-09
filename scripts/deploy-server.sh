#!/usr/bin/env bash
# Puts the backend (server/) on the server and restarts it. The systemd unit and the nginx location
# are set up once by hand: see the README.
#   scripts/deploy-server.sh <ssh host>
set -euo pipefail
host=$1
here=$(cd "$(dirname "$0")/.." && pwd)
rsync -rltz --delete --exclude '*.test.ts' "$here/server/" "$host:/opt/kailian-api/server/"
ssh "$host" 'chmod -R a+rX /opt/kailian-api && systemctl restart kailian-api && sleep 1 && systemctl is-active kailian-api'
