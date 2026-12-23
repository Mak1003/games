#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
if [[ "$EUID" == 0 || "$PWD" != "$HOME/playingmonkey" ]]; then
  echo 'Run without sudo from the checkout at ~/playingmonkey.' >&2
  exit 1
fi
if [[ ! -r "$HOME/.local/state/playingmonkey/rooms.sqlite" ]]; then
  echo 'Start the private arcade first. Its database is missing or unreadable.' >&2
  exit 1
fi
export PATH="/snap/bin:$PATH"
units=(ops/virtualbox/playingmonkey-backup.{service,timer})
dest="$HOME/.config/systemd/user"
for unit in "${units[@]}"; do
  target="$dest/${unit##*/}"
  if [[ -L "$target" ]] || { [[ -e "$target" ]] && ! cmp -s "$unit" "$target"; }; then
    echo "Review the existing $target before replacing it." >&2
    exit 1
  fi
done
systemd-analyze --user verify "${units[@]}"
# Exercise recovery against a disposable database before enabling the timer.
node tests/virtualbox.mjs
install -Dm644 -t "$dest" "${units[@]}"
systemctl --user daemon-reload
systemctl --user start playingmonkey-backup.service
echo 'First private backup verified.'
systemctl --user enable --now playingmonkey-backup.timer
systemctl --user list-timers --all playingmonkey-backup.timer --no-pager
