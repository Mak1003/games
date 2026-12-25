'use strict';
// Two private Ludo seats on a disposable local server.
const assert=require('node:assert/strict');
const {existsSync}=require('node:fs');
const {chromium}=require('playwright');
const base=process.env.BASE_URL||'http://127.0.0.1:3000';
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(base).hostname));
const shots=process.env.SHOTS;
async function checkComposer(page) {
  await page.waitForSelector('#chatText');
  const layout=await page.evaluate(()=>{
    const box=id=>document.getElementById(id).getBoundingClientRect();
    return {
      fullWidth:box('chatText').width>=box('chat').width-34,
      tall:box('chatText').height>=96,
      overflow:document.documentElement.scrollWidth>innerWidth+1,
      send:document.querySelector('#sendText button').offsetHeight>=44
    };
  });
  assert.deepEqual(layout,{fullWidth:true,tall:true,overflow:false,send:true});
}
(async()=>{
  const browser=await chromium.launch({executablePath:existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined});
  try {
    const errors=[];
    const a=await browser.newPage({viewport:{width:1366,height:920}});
    const b=await browser.newPage({viewport:{width:360,height:800},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
    for(const p of [a,b]){
      p.on('pageerror',e=>errors.push(e.message));
      p.setDefaultTimeout(18000);
      await p.addInitScript(()=>{
        window.motion=[];
        document.addEventListener('animationstart',e=>{
          if(e.target.closest('#jungle'))window.motion.push(e.animationName);
        });
      });
    }
    await a.goto(base+'/games/ludo/');
    await a.press('.choices button:nth-child(3)','Enter');
    await a.selectOption('#playerCount','2');
    await a.click('#createRoom');
    await a.waitForSelector('#codeText');
    await b.goto(a.url());
    await b.tap('#joinRoom button');
    await a.click('#enableText');
    await a.waitForSelector('#enableText:text("Turn text off")');
    assert.equal(await a.isVisible('#chatText'),false);
    await b.tap('#enableText');
    await Promise.all([a,b].map(checkComposer));
    const chat=a.locator('#chatText');
    const text='Race to the finish?';
    await chat.fill('a'.repeat(120));
    assert.equal(await a.innerText('#chatCount'),'120 / 120');
    await chat.fill(text);
    await a.waitForFunction(()=>window.motion.includes('monkeyHop'));
    await chat.press('Shift+Enter');
    await a.keyboard.type('I am ready!');
    assert.equal(await chat.inputValue(),text+'\nI am ready!');
    assert.equal(await a.innerText('#chatCount'),(await chat.inputValue()).length+' / 120');
    await chat.press('Enter');
    await a.waitForFunction(()=>window.motion.includes('canopyDash'));
    await a.waitForSelector('#jungle.far');
    assert.equal(await chat.inputValue(),'');
    assert.equal(await a.innerText('#chatCount'),'0 / 120');
    await b.locator('#messages',{hasText:text+' I am ready!'}).waitFor();
    await b.tap('#chatText');
    await b.fill('#chatText','Bring it on!');
    if(shots)await b.locator('#chat').screenshot({path:shots+'/mobile-chat.png'});
    await b.tap('#sendText button');
    await a.locator('#messages',{hasText:'Bring it on!'}).waitFor();
    await a.waitForFunction(()=>window.motion.filter(m=>m==='canopyDash').length===2);
    await a.waitForSelector('#jungle:not(.far):not(.running)');
    assert.deepEqual(await b.evaluate(()=>window.motion),[]);
    if(shots){
      await chat.fill('Just one more roll…');
      await a.waitForSelector('#jungle:not(.typing)');
      await a.locator('#table').screenshot({path:shots+'/desktop-chat.png'});
    }
    await a.reload();
    await a.locator('#messages',{hasText:'Bring it on!'}).waitFor();
    assert.deepEqual(await a.evaluate(()=>window.motion),[]);
    await a.click('#muteChat');
    await a.waitForSelector('#chatText',{state:'hidden'});
    await b.tap('#chat summary');
    await b.tap('#reactions button:first-child');
    await b.locator('#messages',{hasText:'Good luck!'}).waitFor();
    // Wait for the new quick message to reach the muted seat.
    await a.waitForResponse(async response=>{
      if(!response.url().endsWith('/api/rooms'))return false;
      return (await response.json()).messages?.at(-1)?.text==='Good luck!';
    });
    assert.deepEqual(await a.evaluate(()=>window.motion),[]);
    assert.equal(await a.innerText('#messages'),'');
    await a.click('#muteChat');
    await a.waitForSelector('#chatText');
    for(const width of [320,390,800,801,1024]){
      await a.setViewportSize({width,height:800});
      await checkComposer(a);
    }
    await a.locator('#messages',{hasText:'Good luck!'}).waitFor();
    assert.deepEqual(await a.evaluate(()=>window.motion),[]);
    await a.click('#chat summary');
    await a.click('#reactions button:nth-child(2)');
    await a.waitForFunction(()=>window.motion.includes('canopyDash'));
    await b.locator('#messages',{hasText:'Nice move!'}).waitFor();
    assert.deepEqual(errors,[]);
    console.log('Jungle Chat passed — consent, keyboard, touch, two-way animation, reduced motion, mute, restore and widths 320–1366.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
