#!/usr/bin/env bash
# Foreground pilot with a private database. No changes to the running service.
set -euo pipefail
umask 077
export PATH="/snap/bin:$PATH"
cd "$(dirname "$0")/../.."
if [[ $EUID == 0 ]]; then echo "Run as your normal Ubuntu user." >&2; exit 1; fi
node -e 'if (+process.versions.node.split(".")[0]<24) throw Error("Use Node 24 or newer")'
case "${1:-start}" in
  start) python3 ops/virtualbox/pilot-port.py ;;
  restart) ;;
  *) echo "Use phase-2c.sh start or restart." >&2; exit 1 ;;
esac
# Test before interrupting any existing session.
node tests/players.mjs
python3 ops/virtualbox/pilot-port.py "${1:-start}"
PORT=3001 exec node scripts/local.mjs --players --persist
