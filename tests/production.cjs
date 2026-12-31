'use strict';
// Exercise release settings in an isolated copy, keeping generated pages and
// test publisher details out of the real deployment directory.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {tmpdir} = require('node:os');
const {spawnSync} = require('node:child_process');
const {articles}=require('../scripts/articles.cjs');
const {categoryUrl}=require('../scripts/guides.cjs');
const {categories,library} = require('../site/catalog');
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
  const routes=['/','/games/','/daily-run/','/about/','/contact/','/privacy/','/terms/','/guides/',...articles.map(a=>a.url),...categories.slice(1).map(categoryUrl),...library.map(g=>g.url)];
  const urls=[...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  const images=new Set(),titles=new Set(),descriptions=new Set();
  assert.deepEqual(urls.sort(),routes.map(r=>origin+r).sort());
  assert.ok(read('robots.txt').includes(origin+'/sitemap.xml'));
  for(const route of routes) {
    const page=read(route+'index.html');
    assert.ok(page.includes('rel="canonical" href="'+origin+route+'"'),route);
    assert.doesNotMatch(page,/noindex|adsbygoogle|consent\.js/);
    const schema=JSON.parse(page.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1]);
    assert.equal(schema.url,origin+route);
    if(route==='/') assert.deepEqual(schema.isPartOf,{
      '@type':'WebSite',name:'PlayingMonkey',alternateName:'Playing Monkey',url:origin+'/'
    });
    titles.add(page.match(/<title>([^<]+)<\/title>/)[1]);
    descriptions.add(schema.description);
    images.add(schema.image);
    assert.ok(page.includes('property="og:image" content="'+schema.image+'"'),route);
    assert.ok(page.includes('name="twitter:image" content="'+schema.image+'"'),route);
    assert.ok(page.includes('property="og:url" content="'+schema.url+'"'),route);
    assert.match(schema.image,/^https:\/\/pixelrush\.example\/assets\/share\/[\w-]+\.jpg$/);
    const jpg=fs.readFileSync(path.join(site,new URL(schema.image).pathname));
    assert.equal(jpg.readUInt16BE(0),0xffd8);
    assert.doesNotMatch(page,/google-site-verification|msvalidate\.01|analytics\.js|analyticsPrompt/);
    const name=categories.slice(1).find(c=>categoryUrl(c)===route);
    if(name){
      const games=library.filter(g=>g.cat===name);
      assert.equal(schema['@type'],'CollectionPage');
      assert.deepEqual(schema.mainEntity.itemListElement.map(item=>item.url),games.map(g=>origin+g.url));
      for(const g of games){
        assert.ok(page.includes('href="'+g.url+'"'),g.id);
        assert.ok(read(g.url+'index.html').includes('href="'+route+'"'),g.id);
      }
    }
    for(const item of ['privacy','terms','contact'])assert.ok(page.includes('href="/'+item+'/"'));
  }
  assert.equal(titles.size,routes.length);
  assert.equal(descriptions.size,routes.length);
  const graphics=library.filter(g=>!g.pack||fs.existsSync(path.join(site,'assets/share',g.id+'.jpg')));
  assert.equal(images.size,graphics.length+categories.length-1+2);
  const search={GOOGLE_SITE_VERIFICATION:'mock_1234-5678',BING_SITE_VERIFICATION:'a'.repeat(32),GA4_ID:'G-123ABC1234'};
  build({GA4_ID:'<script>'},/GA4_ID/);
  build({GOOGLE_SITE_VERIFICATION:'bad" onclick="bad'},/GOOGLE_SITE_VERIFICATION/);
  build({BING_SITE_VERIFICATION:'<b>'},/BING_SITE_VERIFICATION/);
  build(search);
  for (const route of routes) {
    const html=read(route+'index.html');
    if (route==='/privacy/') assert.doesNotMatch(html,/id="analyticsPrompt"/);
    else assert.match(html,/<dialog id="analyticsPrompt"/,route);
  }
  assert.match(read('index.html'),/google-site-verification" content="mock_1234-5678"/);
  assert.match(read('index.html'),/msvalidate\.01" content="a{32}"/);
  assert.match(read('privacy/index.html'),/id="analyticsAllow"/);
  assert.match(read('privacy/index.html'),/id="analyticsStop"/);
  assert.match(read('index.html'),/href="\/privacy\/#analytics">Analytics choices<\/a>/);
  assert.doesNotMatch(read('privacy/index.html'),/no third-party advertising or analytics/);
  assert.match(read('games/net/index.html'),/analytics\.js" data-id="G-123ABC1234"/);
  assert.doesNotMatch(read('games/net/index.html'),/google-site-verification|msvalidate\.01|googletagmanager/);
  build();
  for(const name of ['404.html','favorites/index.html']) {
    assert.match(read(name),/noindex/);
    assert.doesNotMatch(read(name),/rel="canonical"/);
  }
  assert.doesNotMatch(read('contact/index.html'),/mailto:/);
  assert.match(read('contact/index.html'),/github.com\/Mak1003\/games\/issues\/new/);
  assert.match(read('privacy/index.html'),/no private support inbox/);
  build({SUPPORT_EMAIL:'invalid"@address.example'},/SUPPORT_EMAIL/);
  build({SITE_URL:'http://example.org'},/HTTPS origin/);
  const review={ADSENSE_CLIENT:'ca-pub-1234567890123456'};
  const enabled={...review,ADSENSE_SLOT:'1234',ADSENSE_ENABLED:'true'};
  const sponsor={SPONSOR_NAME:'Example & Co',SPONSOR_URL:'https://example.org'};
  build({ADSENSE_CLIENT:'ca-pub-1234'},/ADSENSE_CLIENT/);
  build({...enabled,ADSENSE_SLOT:'x'},/ADSENSE_SLOT/);
  build({...enabled,ADSENSE_ENABLED:'yes'},/ADSENSE_ENABLED/);
  build({ADSENSE_SLOT:'1234'},/requires ADSENSE_CLIENT/);
  build({...review,ADSENSE_ENABLED:'true'},/requires ADSENSE_CLIENT/);
  build({...enabled,...sponsor},/or AdSense/);
  for(const settings of [review,{...review,ADSENSE_SLOT:'1234'},{...enabled,ADSENSE_ENABLED:'false'}]){
    build(settings);
    assert.equal(read('ads.txt').trim(),'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0');
    assert.match(read('index.html'),/google-adsense-account" content="ca-pub-1234567890123456"/);
    for(const route of routes)
      assert.doesNotMatch(read(route+'index.html'),/adsbygoogle|consent\.js|id="ad"|googlesyndication|id="adChoices"/,route);
  }
  build({...enabled,SUPPORT_EMAIL:'help+games@example.org'});
  for(const page of ['contact','privacy','terms'])
    assert.ok(read(page+'/index.html').includes('mailto:help%2Bgames@example.org'));
  for(const route of [...routes,'/favorites/']){
    const html=read(route+'index.html');
    const browsing=route==='/';
    assert.equal(html.includes('hidden id="ad"'),browsing,route);
    assert.equal(html.includes('id="adChoices"'),browsing,route);
    assert.equal(html.includes('src="/consent.js"'),browsing,route);
    assert.doesNotMatch(html,/adsbygoogle|src="https:\/\/pagead/);
  }
  assert.doesNotMatch(read('404.html'),/consent\.js|google-adsense-account/);
  assert.match(read('privacy/index.html'),/Google may use/);
  build(sponsor);
  assert.doesNotMatch(read('games/sky-hop/index.html'),/rel="sponsored/);
  assert.match(read('index.html'),/Example &amp; Co/);
  assert.match(read('privacy/index.html'),/paid sponsor/);
  assert.equal(fs.existsSync(path.join(site,'ads.txt')),false);
  const netlify={NETLIFY:'true',SITE_URL:'',URL:'https://pixelrush-test.netlify.app'};
  for(const context of ['deploy-preview','branch-deploy','production']){
    build({...netlify,...search,...enabled,CONTEXT:context,SITE_URL:context==='production'?origin:''});
    assert.match(read('_headers'),/X-Robots-Tag: noindex/);
    assert.match(read('_headers'),/Content-Type: application\/wasm/);
    for(const route of routes){
      const html=read(route+'index.html');
      assert.match(html,/name="robots" content="noindex"/);
      assert.doesNotMatch(html,/rel="canonical"|google-site-verification|msvalidate\.01|analytics\.js|adsbygoogle|consent\.js|google-adsense-account/);
    }
    assert.match(read('privacy/index.html'),/hosts this test version/);
    assert.doesNotMatch(read('robots.txt'),/Sitemap:/);
    for(const file of ['ads.txt','sitemap.xml'])assert.equal(fs.existsSync(path.join(site,file)),false);
  }
  build({...netlify,...sponsor,CONTEXT:'production'});
  assert.doesNotMatch(read('index.html'),/rel="sponsored/);
  build({SITE_URL:''});
  assert.equal(fs.existsSync(path.join(site,'sitemap.xml')),false);
  assert.doesNotMatch(read('index.html'),/rel="canonical"|rel="sponsored/);
  console.log('Production build passed for '+routes.length+' public routes, 404, privacy, support and ad settings.');
} finally {
  fs.rmSync(root,{recursive:true,force:true});
}
