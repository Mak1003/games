const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const {chromium} = require('playwright');
const {library} = require('../site/catalog');
const base = process.env.BASE_URL || 'http://127.0.0.1:3000';

async function check(browser, width) {
  const phone = width < 700;
  const context = await browser.newContext({viewport:{width,height:850},isMobile:phone,hasTouch:phone});
  const page = await context.newPage();
  const calls = [], errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>errors.push(e.message));
  // Exercise the external navigation without loading ad inventory or joining public matches.
  await context.route('**/*',route=>{
    const url = new URL(route.request().url());
    if (url.origin === base) return route.continue();
    calls.push(url.href);
    return route.fulfill({contentType:'text/html',body:'<p>Test game</p>'});
  });
  const use = loc => phone ? loc.tap() : loc.press('Enter');
  await page.goto(base+'/');
  const partners=library.filter(g=>g.partner);
  assert.equal(partners.length,8);
  assert.deepEqual(await page.locator('#partners h3').allTextContents(),partners.map(g=>g.name));
  for(const g of partners){
    await page.goto(base+g.url+'?play');
    await page.locator('.launch img').evaluate(img=>img.decode());
    assert.equal(await page.locator('iframe').count(),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),g.id);
    await use(page.locator('.game .favorite'));
    assert.deepEqual(calls,[]);
    const button=page.locator('.launch a.primary');
    if(g.id==='openfront'){
      const opened=context.waitForEvent('page');
      await use(button);
      const target=await opened;
      await target.waitForLoadState();
      assert.equal(target.url(),'https://openfront.io/');
      await target.close();
    }else{
      await use(button);
      await page.frameLocator('#viewport iframe').getByText('Test game').waitFor();
      const box=await page.locator('iframe').boundingBox();
      assert.ok(box.width>width*.62 && box.height>=300 && box.x>=0 && box.x+box.width<=width,g.id+JSON.stringify(box));
      assert.equal(await page.locator('.guestBar a').getAttribute('href'),g.partner);
      await use(page.locator('#exitGuest'));
      assert.equal(await page.locator('iframe').count(),0);
      assert.ok(await button.isVisible());
    }
    assert.deepEqual(calls.splice(0),[g.partner]);
  }
  await page.goto(base+'/favorites/');
  assert.deepEqual(await page.locator('#saved h3').allTextContents(),partners.map(g=>g.name).reverse());
  assert.deepEqual(errors,[]);
  await context.close();
  console.log(width+'px partner discovery, consent, launch, close and favorites passed.');
}
(async()=>{
  const executablePath=process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
  const browser=await chromium.launch({executablePath});
  try {for(const width of [1366,390,320]) await check(browser,width);}
  finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
