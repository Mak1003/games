'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {existsSync}=require('node:fs');
const url=process.env.BASE_URL||'http://127.0.0.1:3000';
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname));
const errors=[];
const act=async(p,selector)=>{
  const target=p.locator(selector).first();
  if(p.viewportSize().width<500)await target.tap();
  else await target.press('Enter');
};
async function localLudo(p){
  await p.goto(url+'/games/ludo/');
  await act(p,'.colourRow [aria-label="Green"]');
  assert.equal(await p.locator('#turn').textContent(),'Green’s turn');
  assert.ok(await p.locator('.colourRow button').evaluateAll(bs=>bs.every(b=>b.offsetWidth===b.offsetHeight)));
  // Fix only local dice for this test. Online dice remain server-generated.
  const roll=async n=>{
    await p.evaluate(value=>{Math.random=()=>(value-.5)/6;},n);
    await act(p,'#rollDice:enabled');
  };
  for(let i=0;i<10;i++){
    await roll(6);
    await act(p,'.picks button:first-child');
  }
  await roll(2);
  assert.equal(await p.locator('.picks').count(),0);
  assert.match(await p.innerText('#detail'),/home! Roll again/);
  assert.match(await p.innerText('.roster .current'),/1\/4 home/);
  assert.equal(await p.locator('#rollDice').isEnabled(),true);
  await roll(6);
  await act(p,'.picks button:nth-child(2)');
  await roll(3);
  assert.equal(await p.locator('.picks').count(),0);
  assert.match(await p.innerText('#detail'),/Pawn 2 moved/);
  assert.equal(await p.innerText('#turn'),'Red’s turn');
}
async function game(pages,id){
  const host=pages[0];
  await Promise.all(pages.map(async p=>{
    await p.goto(url+'/games/'+id+'/');
    await p.locator('#reset:enabled').waitFor();
    await act(p,'.choices button:nth-child(2)');
    await p.selectOption('#playerCount','3');
    assert.equal(await p.locator('.roster>div').count(),3);
    if(id==='ludo'){
      await act(p,'.colourRow [aria-label="Blue"]');
      assert.deepEqual(await p.locator('.colourValue').allTextContents(),['Blue','Green','Gold']);
      assert.equal(await p.locator('#turn').textContent(),'Blue’s turn');
    }
    if(id==='crazy-eights'){
      assert.equal(await p.locator('.hand button').count(),0);
      await act(p,'.reveal');
      assert.equal(await p.locator('.hand button').count(),5);
    }
    await act(p,'.choices button:nth-child(3)');
    await p.selectOption('#playerCount','4');
  }));
  if(id==='ludo')await act(host,'.colourRow [aria-label="Blue"]');
  await act(host,'#createRoom');
  await host.locator('#codeText:visible').waitFor();
  const code=await host.locator('#codeText').textContent();
  await Promise.all(pages.slice(1).map(async(p,i)=>{
    if(i===0){
      await p.goto('about:blank');
      await p.goto(host.url());
      await p.locator('#roomCode:visible').waitFor();
      assert.equal(await p.inputValue('#roomCode'),code);
    }else await p.fill('#roomCode',code);
    if(id==='ludo')await act(p,'.colourRow [aria-label="'+['Gold','Red','Green'][i]+'"]');
    await act(p,'#joinRoom button');
  }));
  await Promise.all(pages.map(async p=>{
    await p.locator('.roster>div:nth-child(4)').waitFor();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow');
    assert.equal(await p.locator('#turn').textContent(),id==='ludo'?'Blue’s turn':'Red’s turn');
  }));
  const names=await Promise.all(pages.map(p=>p.locator('#connection').textContent()));
  assert.equal(new Set(names.map(n=>n.split(' · ')[0])).size,4);
  if(id==='memory-match'){
    await act(host,'.tile');
    await pages[1].locator('.tile.face').waitFor();
    await act(host,'.tile:enabled');
    await pages[2].locator('.tile.face').nth(1).waitFor();
  }else if(id==='crazy-eights'){
    const card=host.locator('.hand button:enabled').first();
    if(await card.count()){
      const wild=(await card.textContent()).startsWith('8');
      await act(host,'.hand button:enabled');
      if(wild)await act(host,'.suitPicker button');
    }else await act(host,'.stock');
    await pages[1].locator('#turn',{hasText:'Green'}).waitFor();
  }else{
    await act(host,'#rollDice');
    await pages[1].waitForFunction(()=>/rolled|Rolled/.test(document.querySelector('#detail').textContent));
    if(id==='ludo'&&await host.locator('.picks').count()){
      await act(host,'.picks button:enabled');
      await host.locator('.picks').waitFor({state:'detached'});
    }
  }
  const after=await host.locator('#detail').textContent();
  const hand=await host.locator('.hand').allTextContents();
  await host.reload();
  await host.locator('.roster>div:nth-child(4)').waitFor();
  assert.equal(await host.locator('#detail').textContent(),after);
  assert.deepEqual(await host.locator('.hand').allTextContents(),hand);
  assert.match(await host.locator('#connection').textContent(),id==='ludo'?/You’re Blue/:/You’re Red/);
  if(id==='snakes-and-ladders'){
    await act(pages[1],'#chat summary');
    await act(pages[1],'#reactions button');
    await host.locator('#messages span',{hasText:'Good luck!'}).waitFor();
    await act(pages[2],'#leaveRoom');
    await act(pages[2],'#leaveRoom');
    await host.locator('.roster',{hasText:'Out'}).waitFor();
    assert.equal(await host.locator('#rematch').isVisible(),false);
  }
  console.log(id,'4 independent seats, keyboard, touch, synchronized move and rejoin passed');
}
async function queue(pages){
  for(const p of pages){
    await p.goto(url+'/');
    await p.evaluate(()=>sessionStorage.clear());
    await p.goto(url+'/games/snakes-and-ladders/');
    await act(p,'.choices button:nth-child(3)');
    await p.selectOption('#playerCount','3');
    await act(p,'#findMatch');
    await p.locator('#connection:visible').waitFor();
  }
  await Promise.all(pages.map(p=>p.locator('.roster>div:nth-child(3)').waitFor()));
  assert.equal(new Set(pages.map(p=>p.url())).size,1);
  for(const p of pages){
    await act(p,'#rollDice:enabled');
    await p.locator('#rollDice:disabled').waitFor();
  }
  await pages[0].locator('#rollDice:enabled').waitFor();
  await act(pages[0],'#resign');
  await act(pages[0],'#resign');
  await pages[0].locator('#connection',{hasText:'Watching'}).waitFor();
  await act(pages[0],'#leaveRoom');
  await act(pages[0],'#leaveRoom');
  await pages[0].locator('#findMatch').waitFor();
  await pages[1].locator('#rollDice:enabled').waitFor();
  await act(pages[1],'#rollDice');
  await pages[2].locator('#rollDice:enabled').waitFor();
  console.log('Three-player matchmaking, touch rolls, resignation, spectator exit and continued play passed');
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)});
  try{
    const pages=await Promise.all([1280,360,390,1024].map(async width=>{
      const p=await browser.newPage({viewport:{width,height:840},isMobile:width<500,hasTouch:width<500});
      p.on('pageerror',e=>errors.push(e.message));
      p.setDefaultTimeout(24000);
      return p;
    }));
    if(!process.env.ONLY||process.env.ONLY.split(',').includes('ludo')){
      await Promise.all(pages.slice(0,2).map(localLudo));
      console.log('Ludo keyboard and touch forced moves and bonus roll passed');
    }
    for(const id of ['ludo','snakes-and-ladders','memory-match','crazy-eights']){
      if(!process.env.ONLY||process.env.ONLY.split(',').includes(id))await game(pages,id);
    }
    if(!process.env.ONLY||process.env.ONLY==='queue')await queue([pages[1],pages[2],pages[0]]);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
