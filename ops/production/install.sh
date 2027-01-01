#!/usr/bin/env bash
# Install a private, loopback-only release alongside the VM pilot. Never start a tunnel.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
export PATH="/snap/node/current/bin:/snap/bin:$PATH"
export NODE_OPTIONS=--disable-warning=MODULE_TYPELESS_PACKAGE_JSON
die() { echo "$*" >&2; exit 1; }
ctl() { systemctl --user "$@"; }
base="$HOME/.local/share/playingmonkey-prod"
units="$HOME/.config/systemd/user"
app=playingmonkey-prod.service
timer=playingmonkey-prod-backup.timer
job=playingmonkey-prod-backup.service
action=${1:-install}
url=http://127.0.0.1:8181
probe() { curl -sS --noproxy '*' --max-time 4 -H 'Host: playingmonkey.in' "$@"; }
healthy() {
  ctl is-active --quiet "$app" &&
    probe -f "$url/" | cmp -s - "$base/current/site/index.html" &&
    [[ "$(probe -o /dev/null -w '%{http_code}' -H 'Origin: https://playingmonkey.in' -H 'Content-Type: application/json' -d '{}' "$url/api/rooms")" == 400 ]] &&
    [[ "$(probe -o /dev/null -w '%{http_code}' "$url/api/players")" == 404 ]]
}
status() {
  healthy || die 'Origin check failed. Inspect journalctl --user -u playingmonkey-prod -n 25.'
  ctl is-enabled --quiet "$app" && ctl is-enabled --quiet "$timer" && ctl is-active --quiet "$timer" || die 'Check startup or timer.'
  echo "Release $(basename "$(readlink -f "$base/current")")"
  echo 'Origin and guest rooms OK on 127.0.0.1:8181. Automatic startup and backup timer enabled.'
  ctl list-timers "$timer" --no-pager
}
switch_to() {
  ln -s "$1" "$base/next-$$" && mv -Tf "$base/next-$$" "$base/current" || return 1
  for unit in "$app" "$job" "$timer"; do
    install -m 600 "$1/ops/production/$unit" "$units/$unit" || return 1
  done
  ctl daemon-reload && ctl enable "$app" "$timer" && ctl restart "$app" || return 1
  for attempt in {1..20}; do
    if healthy 2>/dev/null; then
      ctl start "$job" && ctl restart "$timer" || return 1
      return 0
    fi
    sleep 1
  done
  return 1
}
[[ $EUID != 0 ]] || die 'Use your normal Ubuntu login without sudo.'
case "$action" in
  status) status; exit ;;
  install|rollback) ;;
  *) die 'Use install, rollback or status.' ;;
esac
[[ "$(loginctl show-user "$(id -un)" -p Linger --value)" == yes ]] || die 'Enable loginctl linger for this user first.'
node -e 'if (+process.versions.node.split(".")[0]!==24) throw Error("Use Node 24 LTS")'
mkdir -p "$units" "$base/releases"
exec 9>"$base/install.lock"
flock -n 9 || die 'Another deployment is running.'
old=$(readlink -e "$base/current" || true)
if [[ -z "$old" ]]; then
  for unit in "$app" "$timer" "$job"; do
    [[ ! -e "$units/$unit" && ! -L "$units/$unit" ]] || die "Existing unit found. Review $unit first."
  done
  [[ -z "$(ss -ltnH 'sport = :8181')" ]] || die 'Port 8181 already in use. No existing process was stopped.'
else
  [[ "$old" == "$base/releases/"* ]] || die 'Unexpected release path.'
fi
if [[ "$action" == install ]]; then
  [[ "$(git branch --show-current)" == server/production ]] || die 'Expected server/production.'
  [[ -z "$(git status --porcelain --untracked-files=no)" ]] || die 'Commit or set aside tracked changes first.'
  release="$base/releases/$(git rev-parse HEAD)"
  stage=$(mktemp -d "$base/stage.XXXXXXXX")
  trap 'rm -rf -- "$stage"' EXIT
  git archive HEAD | tar -x -C "$stage"
  (cd "$stage" && node tests/selfhost.mjs && bash ops/production/build.sh)
  if [[ -d "$release" ]]; then
    diff -qr "$stage" "$release" >/dev/null || die 'Existing release differs. Inspect the release before switching.'
  else
    mv -T "$stage" "$release"
  fi
else
  release=$(readlink -e "$base/previous" || true)
  [[ "$release" == "$base/releases/"* && -d "$release" ]] || die 'No previous release available.'
fi
if [[ -s "$HOME/.local/state/playingmonkey-prod/rooms.sqlite" ]]; then
  node "$release/ops/virtualbox/backup.mjs" --production
fi
if ! switch_to "$release"; then
  echo 'Release failed health or backup checks.' >&2
  if [[ -n "$old" && "$old" != "$release" ]]; then
    switch_to "$old" || die 'Rollback needs attention. Check the user journal.'
    echo 'Previous code restored. Database left in place.' >&2
  elif [[ -z "$old" ]]; then
    ctl disable --now "$timer" "$app" || true
  fi
  exit 1
fi
if [[ -n "$old" && "$old" != "$release" ]]; then ln -sfnT "$old" "$base/previous"; fi
status
echo 'SQLite backup verified. No tunnel or DNS changes made.'
