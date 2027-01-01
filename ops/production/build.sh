#!/usr/bin/env bash
# Run only in a disposable release directory.
set -euo pipefail
env -i PATH="$PATH" HOME="$HOME" SITE_URL=https://playingmonkey.in \
  SUPPORT_EMAIL=mak.services2002@gmail.com node build.js
