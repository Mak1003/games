// Only the self-hosted origin can enable Google Identity Services.
import {createHash,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRemoteJWKSet,customFetch,jwtVerify} from 'jose';

const valid=/^\d{5,32}(?:-[a-zA-Z0-9_-]{5,128})?\.apps\.googleusercontent\.com$/;
const keyURL=new URL('https://www.googleapis.com/oauth2/v3/certs');
const cookieName='__Host-pm_google=';
const random=()=>randomBytes(32).toString('hex');
function fail(status,message){throw Object.assign(Error(message),{status});}

export function configuredGoogle(){
  const id=readFileSync(new URL('./google-client-id',import.meta.url),'utf8').trim();
  if(!valid.test(id))throw Error('Expected a public Google Web client ID.');
  return googleIdentity(id);
}

// Retry only the public key request on a temporary upstream failure. Both
// requests share the same five-second deadline. Never resend an ID token.
async function fetchKeys(url,options){
  try{
    const response=await fetch(url,options);
    if(![502,503,504].includes(response.status))return response;
    await response.body?.cancel();
  }catch(error){
    if(!(error instanceof TypeError) || options.signal.aborted)throw error;
  }
  return fetch(url,options);
}
export function googleIdentity(clientId,keys=createRemoteJWKSet(keyURL,{timeoutDuration:5000,[customFetch]:fetchKeys})){
  // In-memory attempts never enter SQLite, backups or URLs. Each attempt is
  // tied to a browser, an action and the original session (or guest state).
  const pending=new Map();
  const browser=req=>(req.headers.get('cookie')||'').split(/;\s*/).find(c=>c.startsWith(cookieName))?.slice(cookieName.length);
  function cleanup(){
    for(const [key,item] of pending)if(item.until<=Date.now())pending.delete(key);
  }
  function start(req,purpose,session){
    cleanup();
    pending.delete(browser(req));
    if(pending.size>=2000)fail(429,'Please try again in a minute.');
    const key=random(),nonce=random();
    pending.set(key,{purpose,session,nonce,until:Date.now()+300000});
    return {config:{clientId,nonce},cookie:cookieName+key+'; HttpOnly; Secure; Path=/; SameSite=Strict; Max-Age=300'};
  }
  function take(req,purpose,session){
    const key=browser(req),item=pending.get(key);
    if(!key)fail(409,'The sign-in cookie is missing or expired. Allow cookies for playingmonkey.in and try again.');
    if(!item || item.until<=Date.now() || item.session!==session || item.purpose!==purpose)
      fail(409,'This sign-in expired or changed in another tab. Try again here.');
    pending.delete(key);
    return item;
  }
  async function authenticate(req,purpose,session,credential){
    const {nonce}=take(req,purpose,session);
    if(typeof credential!=='string'||credential.length>7500)fail(400,'Missing Google credential.');
    let claims;
    try {
      ({payload:claims}=await jwtVerify(credential,keys,{
        algorithms:['RS256'],issuer:['https://accounts.google.com','accounts.google.com'],
        audience:clientId,requiredClaims:['sub','iat','exp','nonce'],maxTokenAge:'5m',clockTolerance:5
      }));
    } catch(error) {
      if(['ERR_JWKS_TIMEOUT','ERR_JOSE_GENERIC','ERR_JWKS_INVALID'].includes(error.code)||error instanceof TypeError)
        fail(503,'The server could not load Google’s sign-in keys. Try again shortly.');
      if(error.code==='ERR_JWT_EXPIRED'||error.claim==='iat'||error.claim==='nbf')
        fail(403,'The Google sign-in time was outside the allowed window. Try again with a fresh sign-in.');
      fail(403,'Google could not verify this sign-in. Start again.');
    }
    if(claims.nonce!==nonce)fail(403,'Google returned a different sign-in attempt. Try again in one tab.');
    if(claims.aud!==clientId || (claims.azp!==undefined && claims.azp!==clientId) ||
        typeof claims.sub!=='string'||!claims.sub.length||claims.sub.length>255)
      fail(403,'Google could not verify this sign-in. Start again.');
    // Sub is the stable Google identity. Never match by email or profile name.
    return createHash('sha256').update('google:'+claims.sub).digest('hex');
  }
  function defer(req,purpose,session,subject){
    const ticket=random();
    pending.set(browser(req),{purpose,session,subject,ticket,until:Date.now()+300000});
    return ticket;
  }
  function confirm(req,purpose,session,ticket){
    const item=take(req,purpose,session);
    if(!item.ticket || ticket!==item.ticket)fail(409,'Start Google sign-in again.');
    return item.subject;
  }
  return {clientId,cleanup,start,authenticate,defer,confirm};
}
