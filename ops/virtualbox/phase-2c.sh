#!/usr/bin/env bash
# Foreground pilot with a private database. No changes to the running service.
set -euo pipefail
umask 077
export PATH="/snap/bin:$PATH"
cd "$(dirname "$0")/../.."
if [[ $EUID == 0 ]]; then echo "Run as your normal Ubuntu user." >&2; exit 1; fi
node -e 'if (+process.versions.node.split(".")[0]<24) throw Error("Use Node 24 or newer")'
node tests/players.mjs
echo "Open http://127.0.0.1:3033/ through your SSH tunnel. Press Ctrl+C to stop."
PORT=3001 exec node scripts/local.mjs --players --persist
