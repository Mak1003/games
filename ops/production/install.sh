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
monitor=playingmonkey-monitor.timer
action=${1:-install}
url=http://127.0.0.1:8181
probe() { curl -sS --noproxy '*' --max-time 4 -H 'Host: playingmonkey.in' "$@"; }
players_ready() {
  if grep -Eq 'src="/players[.]js([?]v=[0-9a-f]+)?"' "$base/current/site/index.html"; then
    [[ "$(probe -o /dev/null -w '%{http_code}' -H 'Origin: https://playingmonkey.in' -H 'Content-Type: application/json' -d '{"action":"session"}' "$url/api/players")" == 200 ]]
  else
    # Earlier releases have no player API.
    [[ "$(probe -o /dev/null -w '%{http_code}' "$url/api/players")" == 404 ]]
  fi
}
healthy() {
  ctl is-active --quiet "$app" &&
    probe -f "$url/" | cmp -s - "$base/current/site/index.html" &&
    [[ "$(probe -o /dev/null -w '%{http_code}' -H 'Origin: https://playingmonkey.in' -H 'Content-Type: application/json' -d '{}' "$url/api/rooms")" == 400 ]] &&
    players_ready
}
status() {
  healthy || die 'Origin check failed. Inspect journalctl --user -u playingmonkey-prod -n 25.'
  ctl is-enabled --quiet "$app" && ctl is-enabled --quiet "$timer" && ctl is-active --quiet "$timer" || die 'Check startup or timer.'
  if [[ -f "$base/current/ops/production/$monitor" ]]; then
    ctl is-enabled --quiet "$monitor" && ctl is-active --quiet "$monitor" || die 'Check the local monitoring timer.'
  fi
  echo "Release $(basename "$(readlink -f "$base/current")")"
  if grep -Eq 'src="/players[.]js([?]v=[0-9a-f]+)?"' "$base/current/site/index.html"; then
    echo 'Player hub and account API enabled.'
  fi
  echo 'Origin and guest rooms OK on 127.0.0.1:8181. Automatic startup and backup timer enabled.'
  ctl list-timers "$timer" "$monitor" --no-pager
}
switch_to() {
  local unit
  local -a extra=()
  if [[ -f "$1/ops/production/$monitor" ]]; then
    extra=(playingmonkey-monitor.service "$monitor")
  elif [[ -f "$units/$monitor" ]]; then
    # Pre-3A releases do not include a monitoring program.
    ctl disable --now "$monitor" || return 1
  fi
  ln -s "$1" "$base/next-$$" && mv -Tf "$base/next-$$" "$base/current" || return 1
  for unit in "$app" "$job" "$timer" "${extra[@]}"; do
    install -m 600 "$1/ops/production/$unit" "$units/$unit" || return 1
  done
  ctl daemon-reload && ctl enable "$app" "$timer" && ctl restart "$app" || return 1
  for attempt in {1..20}; do
    if healthy 2>/dev/null; then
      ctl start "$job" && ctl restart "$timer" || return 1
      if [[ -f "$1/ops/production/$monitor" ]]; then
        [[ "$(probe -f "$url/healthz")" == playingmonkey-ok ]] || return 1
        ctl enable --now "$monitor" && ctl is-active --quiet "$monitor" || return 1
      fi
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
  for unit in "$app" "$timer" "$job" "$monitor" playingmonkey-monitor.service; do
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
  (cd "$stage" && npm ci --prefix ops/production --omit=dev --ignore-scripts --no-audit --no-fund &&
    node tests/players.mjs && node tests/google.mjs && node tests/drive.mjs && node tests/selfhost.mjs && bash ops/production/build.sh)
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
    ctl disable --now "$monitor" || true
  fi
  exit 1
fi
if [[ -n "$old" && "$old" != "$release" ]]; then ln -sfnT "$old" "$base/previous"; fi
status
echo 'SQLite backup verified. No tunnel or DNS changes made.'
