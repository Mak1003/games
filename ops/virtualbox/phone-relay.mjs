import {stripVTControlCharacters} from 'node:util';

// Only the ephemeral, password-protected gateway is forwarded. Use the
// provider's guest account without offering any personal SSH identities.
export function relayArgs(port) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535 || [3000,8088].includes(port))
    throw Error('Expected an ephemeral gateway port.');
  return ['-F','/dev/null','-T','-o','BatchMode=yes','-o','ConnectTimeout=15',
    '-o','ExitOnForwardFailure=yes','-o','ServerAliveInterval=20','-o','ServerAliveCountMax=3',
    '-o','PreferredAuthentications=none','-o','IdentityAgent=none','-o','IdentityFile=none',
    '-o','HostKeyAlgorithms=ssh-ed25519','-o','StrictHostKeyChecking=yes',
    '-o','GlobalKnownHostsFile=none','-o','UserKnownHostsFile=none',
    '-o','KnownHostsCommand=/bin/bash ops/virtualbox/verify-relay.sh %f %t %K',
    '-R','80:127.0.0.1:'+port,'nokey@localhost.run'];
}

export function relayHost(line) {
  // Ignore banners, documentation links and request logs.
  const text = stripVTControlCharacters(line).trim();
  return text.match(/^([a-z0-9-]+\.(?:lhr\.life|localhost\.run))\s+tunneled with tls termination,\s+https:\/\/\1\/?(?:\s|$)/i)?.[1].toLowerCase();
}
