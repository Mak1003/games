'use strict';
// Lab measurements only. This script runs web-vitals in the test browser.
// Nothing from the library is copied into the published site.
const {chromium} = require('playwright');
const {existsSync} = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const base = process.env.BASE_URL || 'http://127.0.0.1:3000';
const samples = ['/', '/games/', '/games/sky-hop/', '/games/chess/', '/games/loopy/'];
const script = path.join(path.dirname(require.resolve('web-vitals')), 'web-vitals.iife.js');

async function measure(browser,route,phone) {
  const page=await browser.newPage({
    viewport:phone?{width:390,height:844}:{width:1366,height:900},
    isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1
  });
  try {
    await page.addInitScript(()=>localStorage.setItem('pixelrush-analytics','no'));
    let bytes=0;
    const wasm=[];
    const client=await page.context().newCDPSession(page);
    await client.send('Network.enable');
    client.on('Network.loadingFinished',event=>{bytes+=event.encodedDataLength});
    page.on('response',response=>{
      if (response.url().endsWith('.wasm')) wasm.push(response.headers()['content-type']);
    });
    await page.addInitScript({content:require('node:fs').readFileSync(script,'utf8')+'\nwindow.webVitals=webVitals;'});
    await page.goto(base+route);
    await page.evaluate(()=>{
      window.metrics={};
      for(const key of ['LCP','CLS','INP']){
        webVitals['on'+key](m=>{window.metrics[m.name]=m.value},{reportAllChanges:true});
      }
    });
    if(route.includes('loopy'))await page.waitForSelector('fieldset:enabled');
    if(route.includes('chess'))await page.waitForSelector('#reset:enabled');
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForLoadState('networkidle');
    assert.deepEqual(wasm,route.includes('loopy')?['application/wasm']:[]);
    const size=Math.round(bytes/1024);
    const interact=async selector=>phone?page.tap(selector):page.click(selector);
    await interact('#profile');
    await page.waitForSelector('dialog[open]');
    await interact('#modal .close');
    await page.waitForFunction(()=>Number.isFinite(window.metrics.LCP));
    // Event Timing need not return an entry for interactions faster than 16 ms.
    await page.waitForTimeout(650);
    const {LCP,CLS,INP}=await page.evaluate(()=>window.metrics);
    return {screen:phone?'phone':'desktop',route,'KiB':size,'LCP ms':Math.round(LCP),
      'CLS':CLS==null?'unreported':+CLS.toFixed(4),'INP ms':INP==null?'unreported':Math.round(INP)};
  } finally {
    await page.close();
  }
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH ||
    (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)});
  try {
    const rows=[];
    for(const phone of [false,true])
      for(const route of samples) rows.push(await measure(browser,route,phone));
    console.table(rows);
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
