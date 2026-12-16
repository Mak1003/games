'use strict';
// Run after publishing or against a local copy of the production build.
const assert = require('node:assert/strict');
const {library, puzzles} = require('../site/catalog');
const {SITE_URL, BASE_URL=SITE_URL} = process.env;
if (!SITE_URL) throw Error('Set SITE_URL to the public HTTPS origin');
const origin = new URL(SITE_URL).origin;
assert.ok(origin.startsWith('https://') && SITE_URL.replace(/\/$/,'')===origin);
const host = new URL(BASE_URL);
const local = ['127.0.0.1','localhost','[::1]'].includes(host.hostname);
assert.ok(host.origin===origin || local,'Only a local test server can override SITE_URL');

async function request(path,status=200) {
  const response=await fetch(host.origin+path,{signal:AbortSignal.timeout(20000)});
  assert.equal(new URL(response.url).origin,host.origin,'Unexpected redirect on '+path);
  assert.equal(response.status,status,path);
  return response;
}
async function verify() {
  const routes=['/','/about/','/contact/','/games/','/privacy/','/terms/','/daily-run/',...library.map(game=>game.url)];
  const robots=await (await request('/robots.txt')).text();
  assert.ok(robots.includes('Sitemap: '+origin+'/sitemap.xml'));
  const xml=await (await request('/sitemap.xml')).text();
  const urls=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  assert.deepEqual(urls.sort(),routes.map(path=>origin+path).sort());
  for(let i=0;i<routes.length;i+=4){
    await Promise.all(routes.slice(i,i+4).map(async path=>{
      const response=await request(path);
      assert.equal(new URL(response.url).pathname,path);
      assert.match(response.headers.get('content-type'),/^text\/html/);
      assert.doesNotMatch(response.headers.get('x-robots-tag')||'',/noindex/i);
      const page=await response.text();
      assert.ok(page.includes('rel="canonical" href="'+origin+path+'"'),path);
      assert.doesNotMatch(page,/name="robots" content="noindex"/);
      if(puzzles.some(game=>game.url===path)){
        assert.match(page, /<iframe[^>]+srcdoc="/,path+' must embed the board directly');
      }
      if(path==='/' && !local){
        assert.equal(response.headers.get('x-content-type-options'),'nosniff');
        assert.equal(response.headers.get('referrer-policy'),'strict-origin-when-cross-origin');
      }
    }));
  }
  assert.match(await (await request('/games/pixelrush-missing/level/',404)).text(),/Page not found/);
  assert.match(await (await request('/games/net/board.html')).text(),/id="puzzlecanvas"/);
  const wasm=await request('/vendor/sgt/net.wasm');
  assert.match(wasm.headers.get('content-type'),/^application\/wasm\b/);
  assert.ok(WebAssembly.validate(await wasm.arrayBuffer()));
  for(const file of ['/app.js','/engine.js','/vendor/chess.js/chess.js']){
    const response=await request(file);
    assert.match(response.headers.get('content-type'),/javascript/);
    await response.arrayBuffer();
  }
  console.log('Verified '+routes.length+' routes, canonical links, robots, sitemap, custom 404, JavaScript and WebAssembly on '+host.origin);
}
verify().catch(error=>{console.error(error);process.exitCode=1});
