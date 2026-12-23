#!/usr/bin/env bash
# Fresh Ubuntu VM only. Leave the SSH and firewall configuration alone.
set -euo pipefail
cd "$(dirname "$0")"
conf=/etc/nginx/conf.d/playingmonkey.conf
default=/etc/nginx/sites-enabled/default
saved=/etc/nginx/playingmonkey-default.disabled

if ! curl -fsS --max-time 5 http://127.0.0.1:3000/ | grep 'og:site_name" content="PlayingMonkey"' >/dev/null; then
  echo 'Start the PlayingMonkey service on 127.0.0.1:3000 first.' >&2
  exit 1
fi

if [[ -f "$conf" ]] && cmp -s playingmonkey.conf "$conf"; then
  echo 'PlayingMonkey configuration is already installed.'
elif [[ -e /etc/nginx || -x /usr/sbin/nginx ]] || systemctl cat nginx.service &>/dev/null; then
  echo 'Existing Nginx installation detected. No changes made. Review the existing sites first.' >&2
  exit 1
else
  if [[ -n "$(ss -Hltn 'sport = :8088')" ]]; then
    echo 'Port 8088 is already in use. No changes made.' >&2
    exit 1
  fi
  sudo apt-get update
  # Hold package startup until the stock port 80 listener is disabled.
  sudo systemctl mask --runtime nginx.service
  trap 'sudo systemctl unmask --runtime nginx.service' EXIT
  sudo apt-get install -y --no-install-recommends nginx
  if [[ -L "$default" && "$(readlink -f "$default")" == /etc/nginx/sites-available/default ]]; then
    sudo mv -n "$default" "$saved"
  fi
  if [[ -e "$default" || -L "$default" ]]; then
    echo 'Unexpected default site. Review /etc/nginx/sites-enabled before starting Nginx.' >&2
    exit 1
  fi
  sudo install -m 0644 playingmonkey.conf "$conf"
  sudo systemctl unmask --runtime nginx.service
  trap - EXIT
fi

sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx
curl -fsSI --retry 3 --retry-connrefused --max-time 5 http://127.0.0.1:8088/
ss -ltn 'sport = :8088'
