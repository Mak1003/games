import {isIPv4} from 'node:net';
import {request} from 'node:https';

function inspectLogin(status,header,marker) {
  if (status === 401) {
    if (header('x-playingmonkey-test') === marker &&
        header('www-authenticate')?.includes('PlayingMonkey phone test')) return null;
    return 'Login prompt did not match this session';
  }
  if (status === 530 || status === 502) return 'Cloudflare cannot reach the tunnel (HTTP '+status+')';
  if (status === 421) return 'Unexpected tunnel hostname or HTTPS header (HTTP 421)';
  return 'Unexpected HTTP '+status;
}

// Override only the address for this single check. The original HTTPS hostname,
// certificate validation, SNI and session marker still have to match.
function probeAddress(host,address,signal) {
  return new Promise((resolve,reject)=>{
    const req = request({
      hostname:host,method:'HEAD',agent:false,family:4,signal,
      lookup:(_name,_options,done)=>done(null,address,4)
    },response=>{
      response.resume();
      resolve(response);
    });
    req.on('error',reject);
    req.end();
  });
}

export async function checkPublicDNS(host,marker,signal,probe=probeAddress) {
  if (!/^[a-z0-9-]+\.trycloudflare\.com$/.test(host)) return 'Unexpected test hostname';
  let address;
  try {
    const response = await fetch('https://cloudflare-dns.com/dns-query?type=A&name='+host,{
      headers:{accept:'application/dns-json'},redirect:'error',cache:'no-store',
      signal:AbortSignal.any([signal,AbortSignal.timeout(5000)])
    });
    if (!response.ok) return 'VM DNS failed and public DNS returned HTTP '+response.status;
    const data = await response.json();
    if (data.Status === 3) return 'Cloudflare public DNS has no record yet (NXDOMAIN)';
    if (data.Status !== 0) return 'VM DNS failed and public DNS returned status '+data.Status;
    address = data.Answer?.find(r=>r.type===1 && isIPv4(r.data))?.data;
    if (!address) return 'Cloudflare public DNS has no IPv4 address yet';
  } catch {
    return 'VM DNS failed and Cloudflare public DNS could not be checked';
  }
  try {
    const response = await probe(host,address,AbortSignal.any([signal,AbortSignal.timeout(6000)]));
    return inspectLogin(response.statusCode,key=>response.headers[key],marker);
  } catch (error) {
    return 'Public DNS resolved, HTTPS failed ('+(error.code || error.name)+')';
  }
}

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
  return inspectLogin(response.status,key=>response.headers.get(key),marker);
}
