'use strict';
// Exercise rotation without a real orientation lock or live external inventory.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {existsSync}=require('node:fs');
const base=process.env.BASE_URL || 'http://127.0.0.1:3000';
const portrait={width:360,height:760}, landscape={width:760,height:360};
async function check(browser) {
  const page=await browser.newPage({viewport:portrait,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==window.top)return;
    localStorage.setItem('pixelrush-analytics','no');
    // Simulate a browser that denies the native request.
    Element.prototype.requestFullscreen=()=>Promise.reject(Error('No native support'));
  });
  await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():
    route.fulfill({contentType:'text/html',body:'Test game'}));
  const cases=[
    ['coil-garden','#miniFull','#mini canvas',1.5],
    ['sky-hop','#full','#stage canvas',1.8],
    ['alpine-rally','#full','#stage canvas',1.8],
    ['ludo','#expandBoard','#board',1],
    ['sudoku','#expandBoard','#board',1],
    ['loopy','#expandBoard','.boardArea iframe'],
    ['bean-party-obby','#expandGuest','#viewport iframe']
  ];
  for(const [id,button,surface,ratio] of cases){
    await page.setViewportSize(portrait);
    await page.goto(base+'/games/'+id+'/');
    if(button==='#full'){
      await page.tap('#go');
      if(id!=='sky-hop')await page.tap('#overlay .primary');
      await page.tap('#pause');
    }
    if(button==='#expandGuest')await page.tap('#loadGuest');
    if(button==='#expandBoard')await page.waitForSelector(id==='loopy'?'fieldset:enabled':'#reset:enabled');
    if(button==='#miniFull')await page.waitForSelector('#miniStart:enabled');
    await page.tap(button);
    await page.waitForSelector('.playFocus');
    for(const view of [landscape,portrait]){
      await page.setViewportSize(view);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      const box=await page.locator(surface).boundingBox();
      const label=id+' '+JSON.stringify(box);
      assert.ok(box.width>210 && box.height>160 && box.x>=-1 && box.y>=-1 &&
        box.x+box.width<=view.width+1 && box.y+box.height<=view.height+1,label);
      if(ratio)assert.ok(Math.abs(box.width/box.height-ratio)<.02,label);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label);
      if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+id+view.width+'.png'});
    }
    if(id==='alpine-rally'){
      await page.tap('#overlay .primary');
      const box=await page.locator(surface).boundingBox();
      const y=box.y+box.height/2;
      await page.mouse.move(box.x+20,y);
      await page.mouse.down();
      assert.equal(await page.evaluate(()=>held),-1);
      await page.mouse.move(box.x+box.width-20,y);
      assert.equal(await page.evaluate(()=>held),1);
      await page.mouse.up();
      assert.equal(await page.evaluate(()=>held),0);
    }
    if(id==='loopy')await page.keyboard.press('Escape');
    else await page.tap(button);
    await page.waitForSelector('.playFocus',{state:'detached'});
    assert.equal(await page.locator('header').evaluate(el=>el.inert),false);
    console.log(id,'rotation, screen fit and exit passed');
  }
  await page.goto(base+'/games/tile-forge/');
  await page.tap('#miniFull');
  await page.tap('#miniStart');
  const key=page.locator('.thumbPad [value=ArrowLeft]');
  assert.ok((await key.boundingBox()).width>=44);
  await page.evaluate(()=>{
    const original=CanvasRenderingContext2D.prototype.createLinearGradient;
    window.draws=0;
    CanvasRenderingContext2D.prototype.createLinearGradient=function(...args){
      window.draws++;
      return original.apply(this,args);
    };
  });
  await page.waitForTimeout(300);
  const before=await page.evaluate(()=>window.draws);
  await page.waitForTimeout(220);
  assert.equal(await page.evaluate(()=>window.draws),before);
  await key.tap();
  await page.waitForFunction(n=>window.draws>n,before);
  if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/pad.png'});
  console.log('Tile Forge stopped painting while idle and woke on touch.');
  assert.deepEqual(errors,[]);
  await page.close();
  const native=await browser.newPage();
  await native.goto(base+'/games/coil-garden/');
  await native.click('#miniFull');
  await native.waitForFunction(()=>document.fullscreenElement?.id==='mini');
  await native.evaluate(()=>document.exitFullscreen());
  await native.waitForSelector('.playFocus',{state:'detached'});
  assert.equal(await native.locator('#miniFull').getAttribute('aria-pressed'),'false');
  console.log('Native fullscreen and browser exit passed.');
  await native.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath:existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined});
  try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
