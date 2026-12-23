// Probe the public route without transmitting the login or following redirects.
export async function checkLogin(host,marker,signal) {
  let response;
  try {
    response = await fetch('https://'+host+'/',{
      method:'HEAD', redirect:'manual', cache:'no-store',
      signal:AbortSignal.any([signal,AbortSignal.timeout(6000)])
    });
  } catch (error) {
    const code = error.cause?.code;
    if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'DNS lookup failed ('+code+')';
    if (error.name === 'TimeoutError') return 'HTTPS connection timed out';
    return 'HTTPS connection failed ('+(code || error.name)+')';
  }
  if (response.status === 401) {
    if (response.headers.get('x-playingmonkey-test') === marker &&
        response.headers.get('www-authenticate')?.includes('PlayingMonkey phone test')) return null;
    return 'Login prompt did not match this session';
  }
  if (response.status === 530 || response.status === 502) return 'Cloudflare cannot reach the tunnel (HTTP '+response.status+')';
  if (response.status === 421) return 'Unexpected tunnel hostname or HTTPS header (HTTP 421)';
  return 'Unexpected HTTP '+response.status;
}
