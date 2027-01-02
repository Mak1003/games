#!/usr/bin/env bash
# Run only in a disposable release directory.
set -euo pipefail
env -i PATH="$PATH" HOME="$HOME" SITE_URL=https://playingmonkey.in \
  ADSENSE_CLIENT=ca-pub-6895440200141381 ADSENSE_ENABLED=false \
  PLAYERS_ENABLED=true SUPPORT_EMAIL=mak.services2002@gmail.com GA4_ID=G-ZKR4T4NXBG node build.js
