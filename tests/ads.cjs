'use strict';
// Build only in a disposable directory. Serve all files and the Google stub
// through Playwright interception so this test cannot send ad traffic.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {tmpdir} = require('node:os');
const {execFileSync} = require('node:child_process');
const {chromium} = require('playwright');
const origin = 'https://pixelrush.example';
const client = 'ca-pub-1234567890123456';
const slot = '1234';
const root = fs.mkdtempSync(path.join(tmpdir(),'pixelrush-ads-'));

async function check(browser,width) {
  const touch = width < 1000;
  const context = await browser.newContext({viewport:{width,height:width===844?390:850},
    hasTouch:touch,isMobile:touch,serviceWorkers:'block'});
  const errors = [];
  let loads = 0;
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) {
      const file = path.join(root,'site',url.pathname,url.pathname.endsWith('/')?'index.html':'');
      return fs.existsSync(file) ? route.fulfill({path:file}) : route.fulfill({status:404});
    }
    if (url.href !== 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+client)
      errors.push(url.href);
    loads++;
    return route.fulfill({contentType:'application/javascript',body:'window.adsbygoogle=[];'});
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', e=>errors.push(e.message));
  const use = sel => touch ? page.tap(sel) : page.press(sel,'Enter');
  const count = ()=>page.evaluate(()=>window.adsbygoogle?.length || 0);
  await page.goto(origin+'/');
  await page.waitForSelector('#analyticsPrompt[open]');
  assert.equal(loads,0);
  await use('#analyticsNo');
  await page.waitForFunction(()=>window.adsbygoogle);
  assert.equal(loads,1);
  await page.evaluate(()=>{
    const fc = window.googlefc;
    window.ready = fc.callbackQueue.find(x=>x.CONSENT_MODE_DATA_READY).CONSENT_MODE_DATA_READY;
    window.pixelRushAdsAllowed = true;
    dispatchEvent(new Event('pixelrush:ads-allowed'));
    ready();
    fc.ConsentModePurposeStatusEnum = {GRANTED:1};
    fc.showRevocationMessage = ()=>window.revoked=true;
    fc.getGoogleConsentModeValues = ()=>{ throw Error('unavailable'); };
    ready();
    fc.getGoogleConsentModeValues = ()=>window.values;
    const keys = ['adStoragePurposeConsentStatus','adUserDataPurposeConsentStatus'];
    for (const status of [0,2,3,4,undefined]) {
      for (const key of keys) {
        window.values = Object.fromEntries(keys.map(k=>[k,k===key?status:1]));
        ready();
      }
    }
    window.values = Object.fromEntries(keys.map(k=>[k,1]));
    window.values.adPersonalizationPurposeConsentStatus = 2;
  });
  assert.equal(await count(),0);
  assert.equal(await page.locator('#ad ins').count(),0);
  await page.evaluate(()=>{ ready(); ready(); });
  assert.equal(await count(),1);
  const ad = page.locator('#ad');
  assert.equal(await ad.locator('ins').getAttribute('data-ad-client'),client);
  assert.equal(await ad.locator('ins').getAttribute('data-ad-slot'),slot);
  assert.equal(await ad.locator('ins').getAttribute('data-tag-for-age-treatment'),'2');
  assert.ok(await ad.evaluate(el=>{
    const rect = el.getBoundingClientRect();
    const gap = rect.top - el.previousElementSibling.getBoundingClientRect().bottom;
    return gap>=150 && rect.left>=0 && rect.right<=innerWidth && rect.height>=300;
  }), 'Placement spacing at '+width);
  await use('#adChoices');
  assert.equal(await page.evaluate(()=>window.revoked),true);
  await page.evaluate(()=>ready());
  assert.equal(await ad.isVisible(),false);
  assert.equal(await count(),1);
  for(const route of ['/games/','/guides/','/guides/ludo-strategy/','/games/sky-hop/','/daily-run/','/privacy/']) {
    await page.goto(origin+route);
    assert.equal(await page.locator('#ad').count(),0);
  }
  await page.addInitScript(()=>Object.defineProperty(navigator,'globalPrivacyControl',{value:true}));
  await page.goto(origin+'/');
  assert.equal(loads,1);
  assert.equal(await ad.isVisible(),false);
  assert.deepEqual(errors,[]);
  await context.close();
  console.log(width+'px consent, placement, withdrawal, game exclusions and GPC passed');
}

(async()=>{
  let browser;
  try {
    for (const file of ['build.js','scripts','site'])
      fs.cpSync(path.join(__dirname,'..',file),path.join(root,file),{recursive:true});
    execFileSync(process.execPath,['build.js'],{cwd:root,env:{
      SITE_URL:origin,GA4_ID:'G-123ABC1234',ADSENSE_CLIENT:client,
      ADSENSE_SLOT:slot,ADSENSE_ENABLED:'true'
    }});
    browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH ||
      (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)});
    for (const width of [1366,320,390,844]) await check(browser,width);
  } finally {
    await browser?.close();
    fs.rmSync(root,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1});
