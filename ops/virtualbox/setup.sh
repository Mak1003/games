#!/usr/bin/env bash
# Install the private user service from this checkout. Run as the SSH user.
set -euo pipefail
cd "$(dirname "$0")/../.."
if [[ "$EUID" == 0 || "$PWD" != "$HOME/playingmonkey" ]]; then
  echo 'Run without sudo from the checkout at ~/playingmonkey.' >&2
  exit 1
fi
export PATH="/snap/bin:$PATH"
node -e 'if (+process.versions.node.split(".")[0] < 24) throw Error("Use Node.js 24 or later"); require("node:sqlite")'
systemctl --user show --property=Version >/dev/null
unit=playingmonkey.service
dest="$HOME/.config/systemd/user/$unit"
if [[ -e "$dest" ]] && ! cmp -s "ops/virtualbox/$unit" "$dest"; then
  echo "An existing service differs. Review $dest before replacing it." >&2
  exit 1
fi
# No production measurement, sponsorship or ad configuration in the private build.
unset SITE_URL NETLIFY GA4_ID ADSENSE_CLIENT ADSENSE_ENABLED ADSENSE_SLOT SPONSOR_NAME SPONSOR_URL
npm ci --ignore-scripts --no-audit --no-fund
npm run build
npm test
npm run test:rooms
node tests/virtualbox.mjs
systemd-analyze --user verify "ops/virtualbox/$unit"
install -Dm644 "ops/virtualbox/$unit" "$dest"
systemctl --user daemon-reload
systemctl --user enable "$unit"
systemctl --user restart "$unit"
for attempt in {1..15}; do
  if systemctl --user is-active --quiet "$unit" &&
      curl --fail --silent --max-time 2 http://127.0.0.1:3000/ | grep 'og:site_name" content="PlayingMonkey"' >/dev/null &&
      [[ -f "$HOME/.local/state/playingmonkey/rooms.sqlite" ]]; then
    echo 'PlayingMonkey is running privately on 127.0.0.1:3000 with SQLite.'
    exit 0
  fi
  sleep 1
done
journalctl --user -u "$unit" -n 20 --no-pager
exit 1
