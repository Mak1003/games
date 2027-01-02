// Read-only checks from the caller's network, without signing in to Cloudflare.
import {createHash} from 'node:crypto';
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
