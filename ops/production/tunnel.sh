#!/usr/bin/env bash
# Create local configuration only. No DNS edits, public routes or tunnel startup.
set -euo pipefail
umask 077
id=${1:-}
[[ "$id" =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]] || { echo 'Expected the tunnel UUID.' >&2; exit 1; }
cred="$HOME/.cloudflared/$id.json"
[[ -s "$cred" && ! -L "$cred" && -O "$cred" ]] || { echo 'Missing local tunnel credential.' >&2; exit 1; }
chmod 600 "$cred"
dir="$HOME/.config/playingmonkey-prod"
mkdir -p "$dir" "$HOME/.config/systemd/user"
tmp=$(mktemp "$dir/ingress.XXXXXX.yml")
trap 'rm -f "$tmp"' EXIT
cat > "$tmp" <<CFG
tunnel: $id
credentials-file: "$cred"
ingress:
  - hostname: playingmonkey.in
    service: http://127.0.0.1:8181
  - hostname: www.playingmonkey.in
    service: http://127.0.0.1:8181
  - service: http_status:404
CFG
cloudflared tunnel --config "$tmp" ingress validate
if [[ "${2:-}" == --check ]]; then
  cloudflared tunnel --config "$tmp" ingress rule https://playingmonkey.in/
  cloudflared tunnel --config "$tmp" ingress rule https://www.playingmonkey.in/
  cloudflared tunnel --config "$tmp" ingress rule https://other.invalid/
  exit
fi
[[ ! -e "$dir/tunnel.yml" ]] || { echo 'Tunnel configuration exists. Review it before changing routes.' >&2; exit 1; }
mv "$tmp" "$dir/tunnel.yml"
install -m 600 "$(dirname "$0")/playingmonkey-tunnel.service" "$HOME/.config/systemd/user/"
systemctl --user daemon-reload
echo 'Tunnel prepared locally. DNS and service activation remain manual.'
