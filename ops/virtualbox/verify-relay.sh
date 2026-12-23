#!/usr/bin/env bash
# OpenSSH KnownHostsCommand. %f is computed by SSH from the presented key.
# ED25519 fingerprint published at https://localhost.run/docs/security/
# and in the DNSSEC-signed SSHFP record for localhost.run.
set -eu
if [[ "$1" == 'SHA256:pG6qrBxubYfWa1Zadu/V0NUgjEDiBds/7e2xzte/QNM' && "$2" == ssh-ed25519 ]]; then
  printf 'localhost.run ssh-ed25519 %s\n' "$3"
fi
