const {chromium}=require('playwright');
const {existsSync}=require('node:fs');
const assert=require('node:assert/strict');
const base=process.env.BASE_URL||'http://127.0.0.1:3000';
const errors=[];
async function match(browser,id) {
  const chess=id==='chess';
  const url=base+'/games/'+id+'/';
  const [a,b]=await Promise.all([false,true].map(async phone=>{
    const context=await browser.newContext({viewport:phone?{width:360,height:780}:{width:1366,height:900},
      hasTouch:phone,isMobile:phone,permissions:['clipboard-read','clipboard-write']});
    await context.addInitScript(()=>localStorage.setItem('pixelrush-analytics','no'));
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(18000);
    return page;
  }));
  const turn=p=>p.locator('#connection').filter({hasText:'Your turn'}).waitFor();
  const use=(p,selector)=>p===a?p.press(selector,'Enter'):p.tap(selector);
  await a.goto(url);
  await a.getByRole('button',{name:'Online',exact:true}).click();
  await use(a,'#createRoom');
  await a.waitForSelector('#codeText');
  const code=await a.innerText('#codeText');
  assert.match(code,/^[A-HJ-NP-Z2-9]{10}$/);
  await use(a,'#copyRoom');
  await a.waitForFunction(async link=>await navigator.clipboard.readText()===link,url+'#room='+code);
  if (chess) {
    await b.goto(url+'#room='+code);
    await b.waitForSelector('#roomCode');
    assert.equal(await b.inputValue('#roomCode'),code);
  } else {
    await b.goto(url);
    await b.getByRole('button',{name:'Online',exact:true}).tap();
    await b.fill('#roomCode',code.toLowerCase());
  }
  await use(b,'#joinRoom button');
  await turn(a);
  assert.ok(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if (chess) {
    assert.equal(await b.locator('#board button').first().getAttribute('data-square'),'h1');
    await b.tap('[data-square=e7]');
    assert.equal(await b.locator('.legal').count(),0);
    await b.tap('#chat summary');
    await b.tap('#reactions button:first-child');
    await a.locator('#messages').filter({hasText:'Friend · Good luck!'}).waitFor();
  }
  const moves=chess?['f2f3','e7e5','g2g4','d8h4']:[1,2,1,2,1,2,1];
  for (const [i,move] of moves.entries()){
    const p=i%2?b:a;
    await turn(p);
    if(i===0 && chess) await b.context().setOffline(true);
    if(chess){
      for (const square of [move.slice(0,2),move.slice(2)])await use(p,'[data-square='+square+']');
    } else if(p===a)await p.keyboard.press(String(move));
    else await b.tap('#board button:nth-child('+move+')');
    if (i===0 && chess) {
      await b.locator('#connection').filter({hasText:'Reconnecting'}).waitFor();
      await b.context().setOffline(false);
    }
    if(i===1) {
      await turn(a);
      await b.reload();
      await b.locator('#connection').filter({hasText:'Friend’s turn'}).waitFor();
    }
  }
  for (const p of [a,b]){
    await p.locator('#turn').filter({hasText:chess?'Black wins':'Gold wins'}).waitFor();
    assert.equal(await p.locator(chess?'.check':'.line').count(),chess?1:4);
    await use(p,'#leaveRoom');
    await p.waitForSelector('#createRoom');
    await p.context().close();
  }
  console.log(id,'independent desktop and phone seats, invite, refresh, moves and result passed');
}
(async()=>{
  const browser=await chromium.launch({executablePath:existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined});
  try{
    await match(browser,'chess');
    await match(browser,'four-in-a-row');
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
