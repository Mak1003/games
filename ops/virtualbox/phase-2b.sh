#!/usr/bin/env bash
# Switch the existing private user service. The old checkout, unit, Nginx,
# backup timer and SQLite path stay in place. Run as the regular SSH user.
set -euo pipefail
umask 077
export PATH="/snap/bin:$PATH"
cd "$(dirname "$0")/../.."
die() { echo "$*" >&2; exit 1; }
case "${1:-}" in
  install|rollback|status) action=$1 ;;
  *) die 'Use phase-2b.sh install, status or rollback.' ;;
esac
old="$HOME/playingmonkey"
new="$HOME/playingmonkey-2b"
[[ $EUID != 0 && "$PWD" == "$new" ]] || die 'Run without sudo from ~/playingmonkey-2b.'
unit=playingmonkey.service
units="$HOME/.config/systemd/user"
dir="$units/$unit.d"
override="$dir/50-phase-2b.conf"
state="$HOME/.local/state/playingmonkey"
[[ -s "$state/rooms.sqlite" ]] || die 'Existing private room database not found.'
exec 9>"$state/phase-2b.lock"
flock -n 9 || die 'Another service switch is running.'
ctl() { systemctl --user "$@"; }
config() { printf '%s\n' '[Service]' 'WorkingDirectory=%h/playingmonkey-2b'; }
owned() { [[ -f "$override" && ! -L "$override" ]] && config | cmp -s - "$override"; }
current=$old
[[ ! -L "$dir" && ! -L "$override" ]] || die 'Review the symlink in the service configuration.'
if [[ -e "$override" ]]; then
  owned || die 'An unrelated service override exists. No changes made.'
  current=$new
fi

# Compare the actual page through the private proxy with the selected build.
# A malformed room request must reach the API without creating a room.
healthy() {
  local root=$1 url=http://127.0.0.1:8088
  ctl is-active --quiet "$unit" &&
    [[ "$(ctl show "$unit" -p WorkingDirectory --value)" == "$root" ]] &&
    curl -fsS --noproxy '*' --max-time 3 "$url/games/sudoku/" | cmp -s - "$root/site/games/sudoku/index.html" &&
    [[ "$(curl -sS --noproxy '*' --max-time 3 -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' -d '{}' "$url/api/rooms")" == 400 ]]
}
start_and_check() {
  ctl daemon-reload && ctl restart "$unit" || return 1
  for attempt in {1..12}; do
    if healthy "$1" 2>/dev/null; then return 0; fi
    sleep 1
  done
  return 1
}
summary() {
  echo "Active folder: $1"
  echo 'PlayingMonkey and the backup timer are enabled. Nginx and the room API responded on 127.0.0.1:8088.'
}
for name in "$unit" playingmonkey-backup.service playingmonkey-backup.timer; do
  cmp -s "$units/$name" "$old/ops/virtualbox/$name" || die "Missing or customized $name. Check the original VM setup."
done
[[ "$(loginctl show-user "$(id -un)" -p Linger --value)" == yes ]] || die 'User lingering is disabled.'
ctl is-enabled --quiet "$unit" || die 'Arcade autostart is disabled.'
ctl is-enabled --quiet playingmonkey-backup.timer && ctl is-active --quiet playingmonkey-backup.timer || die 'Check the backup timer.'
systemctl is-enabled --quiet nginx && systemctl is-active --quiet nginx || die 'Check Nginx startup.'
target=$new
if [[ $action == rollback ]]; then target=$old; fi
if [[ $action == status || "$target" == "$current" ]]; then
  healthy "$current" || die 'Service check failed. Inspect journalctl --user -u playingmonkey.'
  summary "$current"
  exit 0
fi
if [[ $action == install ]]; then
  healthy "$old" || die 'Original service check failed. No changes made.'
  [[ -z "$(git status --porcelain)" && "$(git branch --show-current)" == phase-2b ]] || die 'Expected a clean phase-2b checkout.'
  cmp -s ops/virtualbox/backup.mjs "$old/ops/virtualbox/backup.mjs" || die 'Review the difference in backup jobs.'
  node -e 'if (+process.versions.node.split(".")[0]<24) throw Error("Node 24 required")'
  node tests/site.cjs
  node tests/phase2b.mjs
  node tests/virtualbox.mjs
fi
# This remains the original backup job and verifies a copy before restarting.
ctl start playingmonkey-backup.service
echo 'Private SQLite backup verified.'
write_override() {
  mkdir -p "$dir" || return 1
  (set -o noclobber; config > "$override")
}
remove_override() { owned && unlink "$override"; }
restore() {
  trap - EXIT INT TERM HUP
  echo 'Switch failed. Restoring the previous service configuration.' >&2
  if [[ "$current" == "$old" ]]; then
    if [[ -e "$override" ]]; then remove_override || die 'Review the service override.'; fi
  elif [[ ! -e "$override" ]]; then
    write_override || die 'Could not restore the service override.'
  fi
  start_and_check "$current" || die 'Recovery failed. Inspect journalctl --user -u playingmonkey.'
  echo 'Previous service restored.' >&2
  exit 1
}
trap restore EXIT
trap 'exit 1' INT TERM HUP
if [[ "$target" == "$new" ]]; then write_override; else remove_override; fi
start_and_check "$target"
ctl start playingmonkey-backup.service
trap - EXIT INT TERM HUP
summary "$target"
