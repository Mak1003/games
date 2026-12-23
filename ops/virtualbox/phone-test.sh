#!/usr/bin/env bash
# Ubuntu 24.04 amd64. The tunnel is opt-in, foreground only, without sudo.
set -euo pipefail
cd "$(dirname "$0")/../.."
export PATH="/snap/bin:$PATH"
if [[ "$EUID" == 0 || "$(dpkg --print-architecture)" != amd64 ]]; then
  echo 'Run as the regular user on the Ubuntu amd64 VM.' >&2
  exit 1
fi
if ! curl -fsS --max-time 5 http://127.0.0.1:8088/ | grep 'og:site_name" content="PlayingMonkey"' >/dev/null; then
  echo 'Check the private Nginx arcade on port 8088 first.' >&2
  exit 1
fi
node tests/phone-gateway.mjs
if [[ "$#" == 0 ]]; then
  echo 'Local checks passed. No tunnel started.'
  exit 0
fi
if [[ "$#" != 1 || ( "$1" != --start && "$1" != --relay ) || ! -t 0 || ! -t 1 ]]; then
  echo 'Use bash ops/virtualbox/phone-test.sh with --start or --relay in an interactive terminal.' >&2
  exit 1
fi
if [[ "$1" == --relay ]]; then
  provider=localhost.run
  command -v ssh >/dev/null
else
  provider=Cloudflare
  for dir in "$HOME/.cloudflared" /etc/cloudflared /usr/local/etc/cloudflared; do
    if [[ -e "$dir/config.yml" || -e "$dir/config.yaml" ]]; then
      echo 'Existing Cloudflare configuration found. Stopping to avoid conflicts.' >&2
      exit 1
    fi
  done
fi
echo "This opens the VM arcade through $provider with a temporary login for up to 30 minutes."
echo "$provider handles HTTPS traffic. Use only your own devices and test data."
read -r -p 'Type START to continue or press Enter to cancel. ' answer
[[ "$answer" == START ]] || exit 0
if [[ "$1" == --relay ]]; then
  exec node ops/virtualbox/phone-test.mjs --relay
fi
umask 077
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
# Pinned to the SHA256 in Cloudflare's signed amd64 package index.
url=https://pkg.cloudflare.com/cloudflared/pool/main/c/cloudflared/cloudflared_2026.12.2_amd64.deb
curl --proto '=https' -fsSL --max-time 120 "$url" -o "$tmp/client.deb"
echo "a260a36f2ca67f64f71c8cdfda0e1c7a5c8bc32c6da0bb186f4a3e4481a11ac9  $tmp/client.deb" | sha256sum --check --status
dpkg-deb -x "$tmp/client.deb" "$tmp/client"
HOME="$tmp" node ops/virtualbox/phone-test.mjs "$tmp/client/usr/bin/cloudflared"
