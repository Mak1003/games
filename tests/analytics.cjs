'use strict';
// Run against an analytics-enabled build. Intercept every third-party request.
const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const engine = process.env.BROWSER || 'chromium';
const base = process.env.BASE_URL || 'http://127.0.0.1:3000';
const key = 'pixelrush-analytics';

async function check(browser, phone) {
  const context = await browser.newContext({
    viewport: phone ? {width: 360, height: 780} : {width: 1366, height: 900},
    hasTouch: phone, isMobile: phone && engine !== 'firefox', serviceWorkers: 'block'
  });
  const tags = [], errors = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === base) return route.continue();
    if (url.hostname === 'www.googletagmanager.com') tags.push(url.searchParams.get('id'));
    return route.fulfill({contentType:'application/javascript',body:''});
  });
  const page = await context.newPage();
  page.on('pageerror', e=>errors.push(e.message));
  page.setDefaultTimeout(10000);
  const prompt = page.locator('#analyticsPrompt');
  const use = selector=>phone ? page.tap(selector) : page.press(selector,'Enter');
  const choice = ()=>page.evaluate(k=>localStorage.getItem(k),key);
  await page.goto(base+'/');
  await prompt.waitFor();
  const id = await page.locator('script[src="/analytics.js"]').getAttribute('data-id');
  assert.equal(tags.length,0);
  assert.equal(await choice(),null);
  assert.ok(await prompt.evaluate(el=>el.scrollWidth<=el.clientWidth && el.offsetWidth<=innerWidth));
  if (phone) await use('#analyticsLater');
  else await page.keyboard.press('Escape');
  await prompt.waitFor({state:'hidden'});
  assert.equal(await choice(),null);
  await use('#picks .card:first-child a');
  await page.waitForURL(base+'/games/sky-hop/');
  assert.equal(await prompt.isVisible(),false);
  await page.reload();
  await prompt.waitFor();
  await page.keyboard.press('Space');
  assert.equal(await page.locator('#stage').isVisible(),false);
  // Simulate a full day without creating any real traffic in Google Analytics.
  const now = Date.now(), day = 86400000;
  await page.clock.setFixedTime(now);
  await use('#analyticsSnooze');
  await prompt.waitFor({state:'hidden'});
  assert.equal(await choice(),'later:'+(now+day));
  await page.clock.setFixedTime(now+day-1);
  await page.reload();
  assert.equal(await prompt.isVisible(),false);
  assert.equal(tags.length,0);
  await page.clock.setFixedTime(now+day);
  await page.reload();
  await prompt.waitFor();
  assert.equal(tags.length,0);
  await use('#analyticsNo');
  await page.clock.setFixedTime(now+2*day);
  await page.reload();
  assert.equal(await choice(),'no');
  assert.equal(await prompt.isVisible(),false);
  assert.equal(tags.length,0);
  await use('footer a[href="/privacy/#analytics"]');
  await page.waitForURL(base+'/privacy/#analytics');
  await use('#analyticsAllow');
  await page.waitForFunction(()=>window.dataLayer?.length>=3);
  await page.goto(base+'/');
  assert.equal(await prompt.isVisible(),false);
  assert.deepEqual(tags,[id,id]);
  await page.goto(base+'/privacy/#analytics');
  await Promise.all([page.waitForEvent('load'),use('#analyticsStop')]);
  assert.equal(await choice(),'no');
  assert.equal(tags.length,3);

  await page.evaluate(k=>localStorage.removeItem(k),key);
  await page.goto(base+'/games/sky-hop/?play#private');
  await prompt.waitFor();
  await use('#analyticsYes');
  await prompt.waitFor({state:'hidden'});
  const config=await page.evaluate(()=>Array.from(window.dataLayer.find(entry=>entry[0]==='config')));
  assert.equal(config[1],id);
  assert.equal(config[2].page_location,base+'/games/sky-hop/');
  assert.equal(config[2].allow_google_signals,false);
  assert.equal(config[2].allow_ad_personalization_signals,false);
  await page.clock.setFixedTime(now+3*day);
  await page.reload();
  assert.equal(await choice(),'yes');
  assert.equal(await prompt.isVisible(),false);
  assert.equal(tags.length,5);
  await page.addInitScript(()=>Object.defineProperty(navigator,'globalPrivacyControl',{value:true}));
  await page.goto(base+'/');
  assert.equal(await prompt.isVisible(),false);
  assert.equal(tags.length,5);
  assert.deepEqual(errors,[]);
  await context.close();
  console.log(engine,phone?'phone':'desktop','dismissal, 24-hour reminder, saved choices, withdrawal and GPC passed');
}
(async()=>{
  const executablePath = process.env[engine.toUpperCase()+'_PATH'] ||
    (engine==='chromium' && existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
  const browser = await require('playwright')[engine].launch({executablePath});
  try { for (const phone of [false,true]) await check(browser,phone); }
  finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
