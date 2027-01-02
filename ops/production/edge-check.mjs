// Read-only checks from the caller's network, without signing in to Cloudflare.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const origin='https://playingmonkey.in';
async function request(path,status=200) {
  const response=await fetch(new URL(path,origin),{redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'Cache-Control':'no-cache'}});
  assert.equal(response.status,status,path+' returned '+response.status+' instead of '+status);
  return response;
}
const checks={
  async homepage(){
    const home=await request('/');
    assert.match(await home.text(),/rel="canonical" href="https:\/\/playingmonkey\.in\/"/);
    assert.equal(home.headers.get('x-content-type-options'),'nosniff');
    assert.equal(home.headers.get('x-frame-options'),'SAMEORIGIN');
    assert.ok(home.headers.get('cf-ray'),'Missing Cloudflare response ID');
  },
  async publisher(){
    const html=await (await request('/')).text();
    assert.ok(html.split('</head>')[0].includes('<meta name="google-adsense-account" content="ca-pub-6895440200141381">'),'Missing AdSense verification tag');
    assert.doesNotMatch(html,/googlesyndication|adsbygoogle|id="ad"|consent\.js/);
    const sellers=await request('/ads.txt');
    assert.match(sellers.headers.get('content-type')||'',/^text\/plain/);
    assert.equal((await sellers.text()).trim(),'google.com, pub-6895440200141381, DIRECT, f08c47fec0942fa0');
  },
  async redirects(){
    const path='/games/chess/?play';
    for (const domain of ['playingmonkey.in','www.playingmonkey.in']) {
      const redirect=await request('http://'+domain+path,301);
      assert.equal(redirect.headers.get('location'),'https://'+domain+path);
    }
    const www=await request('https://www.playingmonkey.in'+path,308);
    assert.equal(www.headers.get('location'),origin+path);
  },
  async rooms(){
    const response=await request('/api/rooms',405);
    assert.match(response.headers.get('cache-control')||'',/no-store/);
    assert.doesNotMatch(response.headers.get('cf-cache-status')||'',/HIT|STALE|REVALIDATED/i);
    assert.equal((await response.json()).error,'Use POST.');
  },
  async players(){
    const response=await fetch(origin+'/api/players',{method:'POST',redirect:'manual',
      headers:{origin,'Content-Type':'application/json'},body:'{"action":"session"}',
      signal:AbortSignal.timeout(15000)});
    assert.equal(response.status,200);
    assert.match(response.headers.get('cache-control')||'',/no-store/);
    assert.doesNotMatch(response.headers.get('cf-cache-status')||'',/HIT|STALE|REVALIDATED/i);
    assert.equal(response.headers.has('set-cookie'),false);
    assert.deepEqual(await response.json(),{board:[],googleEnabled:true});
    const html=await (await request('/')).text();
    const match=html.match(/src="(\/players\.js\?v=([a-f0-9]{16}))"/);
    assert.ok(match,'Homepage has an outdated player script URL');
    const client=await (await request(match[1])).text();
    assert.equal(createHash('sha256').update(client).digest('hex').slice(0,16),match[2],'Stale player script');
    assert.ok(client.includes('data-do="googleLogin"'),'Google login control is missing');
  },
  async cloudSaves(){
    const html=await (await request('/')).text();
    for(const file of ['progress','cloud']){
      const match=html.match(new RegExp('src="(/'+file+'[.]js[?]v=([a-f0-9]{16}))"'));
      assert.ok(match,'Missing '+file+' script');
      const js=await (await request(match[1])).text();
      assert.equal(createHash('sha256').update(js).digest('hex').slice(0,16),match[2],'Stale '+file+' script');
      if(file==='cloud')assert.ok(js.includes('https://www.googleapis.com/auth/drive.appdata'));
    }
    assert.ok((await (await request('/privacy/')).text()).includes('id="cloud"'),'Missing cloud save privacy notice');
  },
  async googleStart(){
    const response=await fetch(origin+'/api/players',{method:'POST',redirect:'manual',
      headers:{origin,'Content-Type':'application/json'},body:'{"action":"googleStart","purpose":"login"}',
      signal:AbortSignal.timeout(15000)});
    assert.equal(response.status,200,'Google sign-in could not start (HTTP '+response.status+')');
    assert.match(response.headers.get('cache-control')||'',/no-store/);
    const {clientId,nonce}=await response.json();
    assert.ok(clientId===readFileSync(new URL('./google-client-id',import.meta.url),'utf8').trim(),'Unexpected Google client ID');
    assert.ok(/^[a-f0-9]{64}$/.test(nonce),'Missing Google sign-in challenge');
    assert.ok(response.headers.getSetCookie().some(line=>
      /^__Host-pm_google=[a-f0-9]{64}; HttpOnly; Secure; Path=\/; SameSite=Strict; Max-Age=300$/.test(line)),
      'Missing secure Google sign-in cookie');
  },
  async googleKeys(){
    // Use the same Node runtime, URL and timeout as the origin. No player data is sent.
    const start=Date.now();
    const response=await fetch('https://www.googleapis.com/oauth2/v3/certs',
      {redirect:'manual',signal:AbortSignal.timeout(5000)}).catch(error=>{
        throw Error('Cannot reach Google signing keys from this machine ('+(error.cause?.code||error.name)+')');
      });
    assert.equal(response.status,200,'Google signing keys returned HTTP '+response.status);
    const stamp=Date.parse(response.headers.get('date'))+1000*Number(response.headers.get('age')||0);
    if(Number.isFinite(stamp) && (stamp> Date.now()+5000 || stamp<start-6000))
      throw Error('Clock differs from Google. Check timedatectl status on the VM.');
    const {keys}=await response.json();
    assert.ok(keys?.some(key=>key.alg==='RS256' && key.kty==='RSA' && key.kid && key.n && key.e),
      'Google did not return a usable signing key');
  },
  async health(){
    const health=await request('/healthz');
    assert.match(health.headers.get('cache-control')||'',/no-store/);
    assert.match(health.headers.get('strict-transport-security')||'',/max-age=[1-9]/);
    assert.match(health.headers.get('content-security-policy')||'',/frame-ancestors 'self'/);
    assert.equal((await health.text()).trim(),'playingmonkey-ok');
  }
};
for(const [name,check] of Object.entries(checks)){
  try {
    await check();
    console.log('OK '+name);
  } catch (error) {
    console.error('FAIL '+name+' '+error.message.slice(0,170));
    process.exitCode=1;
  }
}
