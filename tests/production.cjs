'use strict';
// Exercise release settings in an isolated copy, keeping generated pages and
// test publisher details out of the real deployment directory.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {tmpdir} = require('node:os');
const {spawnSync} = require('node:child_process');
const {library} = require('../site/catalog');
const root=fs.mkdtempSync(path.join(tmpdir(),'pixelrush-release-'));
const site=path.join(root,'site');
const origin='https://pixelrush.example';
const read=file=>fs.readFileSync(path.join(site,file),'utf8');
function build(env={},error) {
  const result=spawnSync(process.execPath,['build.js'],{
    cwd:root,env:{SITE_URL:origin,...env},encoding:'utf8'
  });
  if(error){
    assert.notEqual(result.status,0);
    assert.match(result.stderr,error);
  } else assert.equal(result.status,0,result.stderr);
}
try {
  for (const file of ['build.js','scripts','site'])
    fs.cpSync(path.join(__dirname,'..',file),path.join(root,file),{recursive:true});
  build();
  const routes=['/','/games/','/daily-run/','/about/','/contact/','/privacy/','/terms/',...library.map(g=>g.url)];
  const urls=[...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  assert.deepEqual(urls.sort(),routes.map(r=>origin+r).sort());
  assert.ok(read('robots.txt').includes(origin+'/sitemap.xml'));
  for(const route of routes) {
    const page=read(route+'index.html');
    assert.ok(page.includes('rel="canonical" href="'+origin+route+'"'),route);
    assert.doesNotMatch(page,/noindex|adsbygoogle|consent\.js/);
    const schema=JSON.parse(page.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1]);
    assert.equal(schema.url,origin+route);
    for(const item of ['privacy','terms','contact'])assert.ok(page.includes('href="/'+item+'/"'));
  }
  for(const name of ['404.html','favorites/index.html']) {
    assert.match(read(name),/noindex/);
    assert.doesNotMatch(read(name),/rel="canonical"/);
  }
  assert.doesNotMatch(read('contact/index.html'),/mailto:/);
  assert.match(read('contact/index.html'),/github.com\/Mak1003\/games\/issues\/new/);
  assert.match(read('privacy/index.html'),/no private support inbox/);
  build({SUPPORT_EMAIL:'invalid"@address.example'},/SUPPORT_EMAIL/);
  build({SITE_URL:'http://example.org'},/HTTPS origin/);
  build({ADSENSE_CLIENT:'ca-pub-1234567890123456'},/numeric slot/);
  build({ADSENSE_CLIENT:'ca-pub-1234567890123456',ADSENSE_SLOT:'1234',SUPPORT_EMAIL:'help+games@example.org'});
  for(const page of ['contact','privacy'])
    assert.ok(read(page+'/index.html').includes('mailto:help%2Bgames@example.org'));
  assert.ok(read('ads.txt').includes('google.com, pub-1234567890123456, DIRECT'));
  assert.match(read('index.html'),/hidden id="ad"/);
  assert.doesNotMatch(read('index.html'),/src="https:\/\/pagead/);
  assert.match(read('privacy/index.html'),/Google may use/);
  build({SPONSOR_NAME:'Example & Co',SPONSOR_URL:'https://example.org'});
  assert.match(read('index.html'),/Example &amp; Co/);
  assert.match(read('privacy/index.html'),/paid sponsor/);
  assert.equal(fs.existsSync(path.join(site,'ads.txt')),false);
  const netlify={NETLIFY:'true',SITE_URL:'',URL:'https://pixelrush-test.netlify.app'};
  build({...netlify,CONTEXT:'production',URL:''},/need URL or SITE_URL/);
  for(const context of ['deploy-preview','branch-deploy']){
    build({...netlify,CONTEXT:context,ADSENSE_CLIENT:'ca-pub-1234567890123456',ADSENSE_SLOT:'123'});
    assert.match(read('_headers'),/X-Robots-Tag: noindex/);
    assert.doesNotMatch(read('index.html'),/adsbygoogle|consent\.js|google-adsense-account/);
    assert.equal(fs.existsSync(path.join(site,'ads.txt')),false);
  }
  build({...netlify,CONTEXT:'production'});
  assert.doesNotMatch(read('_headers'),/noindex/);
  assert.match(read('_headers'),/Content-Type: application\/wasm/);
  assert.ok(read('robots.txt').includes(netlify.URL+'/sitemap.xml'));
  assert.ok(read('games/sky-hop/index.html').includes('rel="canonical" href="'+netlify.URL+'/games/sky-hop/"'));
  build({...netlify,CONTEXT:'production',SITE_URL:origin});
  assert.ok(read('robots.txt').includes(origin+'/sitemap.xml'));
  build({SITE_URL:''});
  assert.equal(fs.existsSync(path.join(site,'sitemap.xml')),false);
  assert.doesNotMatch(read('index.html'),/rel="canonical"|rel="sponsored/);
  console.log('Production build passed for '+routes.length+' public routes, 404, privacy, support and ad settings.');
} finally {
  fs.rmSync(root,{recursive:true,force:true});
}
