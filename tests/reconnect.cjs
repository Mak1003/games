// Keep the same two browser tabs and origin while restarting the SQLite process.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {existsSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const home=mkdtempSync(join(tmpdir(),'playingmonkey-resume-'));
let server, browser, port=0;
async function start(){
  server=spawn(process.execPath,['scripts/local.mjs','--persist'],{
    env:{...process.env,HOME:home,PORT:String(port)},stdio:['ignore','pipe','inherit']
  });
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)});
  port=Number(String(line).match(/127\.0\.0\.1:(\d+)/)[1]);
}
async function stop(){
  if(!server || server.exitCode!=null || server.signalCode)return;
  const exited=once(server,'exit');
  server.kill();
  await exited;
}
async function check(){
  await start();
  const url='http://127.0.0.1:'+port+'/games/sudoku/';
  browser=await chromium.launch({executablePath:existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined});
  const errors=[];
  const [a,b]=await Promise.all([false,true].map(async phone=>{
    const p=await browser.newPage(phone?{isMobile:true,hasTouch:true,viewport:{width:360,height:780}}:{});
    p.setDefaultTimeout(15000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(url);
    await p.getByRole('button',{name:'Online',exact:true}).click();
    return p;
  }));
  const wait=(p,id,text)=>p.locator('#'+id).filter({hasText:text}).waitFor();
  await a.click('#findMatch');
  await wait(a,'connection','Finding opponent');
  await b.tap('#findMatch');
  await wait(a,'connection','Your turn');
  const link=a.url();
  const [i,n]=await a.evaluate(async()=>{
    const {solve}=await import('/vendor/sudoku-core/index.js');
    const board=[...document.querySelectorAll('#board button')].map(c=>+c.textContent||null);
    const cell=board.indexOf(null);
    return [cell,solve(board).board[cell]];
  });
  const writes=[];
  let polls=0;
  b.on('request',r=>{
    if (r.url().endsWith('/api/rooms')) {
      const action=r.postDataJSON().action;
      if(action==='sync') polls++; else writes.push(action);
    }
  });
  await b.context().setOffline(true);
  await wait(b,'roomNote','offline');
  const before=polls;
  await a.locator('#board button').nth(i).click();
  await a.keyboard.press(String(n));
  await wait(a,'turn','Mint 1');
  await b.waitForTimeout(2000);
  assert.equal(polls,before);
  await b.context().setOffline(false);
  await wait(b,'turn','Mint 1');
  assert.deepEqual(writes,[]);
  assert.equal(b.url(),link);
  console.log('Phone offline polling stopped and reconnect restored the missed move without writing.');
  const board=await b.locator('#board button').allTextContents();
  const restored=async(p,turn)=>{
    await wait(p,'connection',turn);
    assert.equal(p.url(),link);
    assert.deepEqual(await p.locator('#board button').allTextContents(),board);
    assert.equal(await p.innerText('#turn'),'Mint 1 · Violet 0');
  };
  await stop();
  await start();
  await a.reload();
  await restored(a,'Opponent’s turn');
  console.log('Same-tab refresh with room link passed after server restart.');
  await b.evaluate(()=>history.replaceState(null,'',location.pathname));
  await b.reload();
  await restored(b,'Your turn');
  console.log('Same-tab refresh without room link restored the correct board and seat.');
  // A tab open before the upgrade has the seat token but no active-room pointer.
  await a.evaluate(()=>{
    sessionStorage.removeItem('pixelrush-active-room:sudoku');
    history.replaceState(null,'',location.pathname);
  });
  let first=true;
  await a.route('**/api/rooms',route=>{
    if(!first)return route.continue();
    first=false;
    return route.fulfill({status:502,body:'Gateway restarting'});
  });
  await a.reload();
  await wait(a,'roomNote','Reconnecting');
  await restored(a,'Opponent’s turn');
  await a.unroute('**/api/rooms');
  console.log('Pre-update seat recovered after a temporary proxy failure during refresh.');
  const guest=await browser.newPage();
  await guest.goto(link);
  await guest.waitForSelector('#joinRoom');
  assert.equal(await guest.isVisible('#match'),false);
  // A missing or expired room must not send the tab into a retry loop.
  await guest.evaluate(()=>{
    sessionStorage.setItem('pixelrush-active-room:sudoku','ABCDEFGH23');
    sessionStorage.setItem('pixelrush-seat:sudoku:ABCDEFGH23','0'.repeat(48));
    history.replaceState(null,'',location.pathname);
  });
  await guest.reload();
  await wait(guest,'roomNote','Room not found');
  assert.equal(await guest.isEnabled('#findMatch'),true);
  await guest.reload();
  await guest.waitForSelector('#tools .choices');
  assert.equal(await guest.isVisible('#onlinePanel'),false);
  await guest.close();
  await a.click('#leaveRoom');
  await a.click('#leaveRoom');
  await a.waitForSelector('#lobby');
  await a.reload();
  await a.waitForSelector('#tools .choices');
  assert.equal(await a.isVisible('#onlinePanel'),false);
  assert.deepEqual(errors,[]);
  console.log('Separate browser cannot resume the seat. Explicit exit stays out.');
}
check().catch(err=>{console.error(err);process.exitCode=1;}).finally(async()=>{
  await browser?.close();
  await stop();
  rmSync(home,{recursive:true,force:true});
});
