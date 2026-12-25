// Exercise anonymous matchmaking across separate browser profiles on localhost.
const {chromium}=require('playwright');
const {existsSync}=require('node:fs');
const assert=require('node:assert/strict');
const url=process.env.BASE_URL||'http://127.0.0.1:3000';
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname),'Use a disposable local server for matchmaking tests');
const games={
  checkers:[[40,33],[17,24]],
  reversi:[[19],[18]],
  gomoku:[[60],[61]],
  'dots-and-boxes':[[1],[3]]
};
const errors=[];
const external=[];
const wait=(p,id,text)=>p.locator('#'+id).filter({hasText:text}).waitFor();
const usable=async p=>{
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Page overflow');
};
async function game(browser,id) {
  const pages=await Promise.all([false,true].map(async mobile=>{
    const page=await browser.newPage({viewport:mobile?{width:360,height:780}:{width:1280,height:900},isMobile:mobile,hasTouch:mobile});
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',r=>{if(new URL(r.url()).origin!==new URL(url).origin) external.push(r.url());});
    page.setDefaultTimeout(22000);
    await page.goto(url+'/games/'+id+'/');
    page.use=async selector=>mobile?page.tap(selector):page.press(selector,'Enter');
    await page.use('#tools .choices button:last-child');
    await page.waitForSelector('#findMatch');
    await usable(page);
    return page;
  }));
  const [a,b]=pages;
  try {
    if (process.env.SHOTS) await a.locator('#table').screenshot({path:process.env.SHOTS+'/'+id+'.png'});
    // The second side queues first. The joining player must still open.
    await b.use('.colourRow button:last-child');
    const second=await b.innerText('.colourValue');
    await b.use('#findMatch');
    await wait(b,'connection','Finding opponent');
    if (id==='chess') {
      await b.use('#leaveRoom');
      await b.waitForSelector('#lobby');
      await b.use('#findMatch');
      await wait(b,'connection','Finding opponent');
    }
    await a.use('.colourRow button:first-of-type');
    const first=await a.innerText('.colourValue');
    await a.use('#findMatch');
    await wait(a,'connection',first+' · Your turn');
    await wait(b,'connection',second+' · Opponent’s turn');
    assert.equal(new URL(a.url()).hash,new URL(b.url()).hash);
    assert.equal(await b.isVisible('#invite'),false);
    if (games[id]) {
      const board=p=>p.locator('#board').evaluate(el=>Array.from(el.children,b=>b.classList.contains('s0')?1:b.classList.contains('s1')?2:0));
      for(const [i,moves] of games[id].entries()){
        for(const index of moves)await pages[i].use('#board button:nth-child('+(index+1)+')');
        await wait(pages[1-i],'connection','Your turn');
        assert.deepEqual(await board(a),await board(b));
        assert.equal((await board(a))[moves.at(-1)],i+1);
      }
      const saved=await board(a);
      await b.reload();
      await wait(b,'connection','Opponent’s turn');
      assert.deepEqual(await board(b),saved);
      for(const page of pages){
        const original=await page.locator('#board').boundingBox();
        assert.ok(Math.abs(original.width-original.height)<2);
        await page.use('#expandBoard');
        const larger=await page.locator('#board').boundingBox();
        assert.ok(larger.width>original.width,JSON.stringify([original.width,larger.width]));
        await usable(page);
        await page.use('#expandBoard');
      }
    }
    if (id==='sudoku') {
      const [i,digit]=await a.evaluate(async()=>{
        const {solve}=await import('/vendor/sudoku-core/index.js');
        const clues=[...document.querySelectorAll('#board button')].map(cell=>+cell.textContent||null);
        const idx=clues.indexOf(null);
        return [idx,solve(clues).board[idx]];
      });
      await a.use('#board button:nth-child('+(i+1)+')');
      await a.keyboard.press(String(digit));
      await wait(b,'turn','Mint 1');
      assert.equal(await b.locator('#board .claimed').textContent(),String(digit));
      await b.tap('#board button:not(.given,.claimed)');
      await b.tap('.digits button:first-child');
      await wait(a,'connection','Your turn');
    }
    if (id==='minesweeper') {
      await a.use('#board button:nth-child(41)');
      await b.waitForSelector('#board .open');
      await wait(b,'connection','Your turn');
      assert.equal(await b.locator('#board .mine').count(),0);
      assert.equal(await a.innerText('#turn'),await b.innerText('#turn'));
    }
    if (id==='four-in-a-row') {
      await a.use('#enableText');
      assert.equal(await a.isVisible('#sendText'),false);
      await b.use('#enableText');
      await a.waitForSelector('#sendText');
      await a.locator('#chatText').pressSequentially('Nice / opening!');
      await a.press('#chatText','Enter');
      await wait(b,'messages','Nice / opening!');
      await wait(a,'peer','Online');
      if(process.env.SHOTS) await b.locator('#table').screenshot({path:process.env.SHOTS+'/phone.png'});
      await b.tap('#messages button');
      await b.selectOption('#reportReason','Spam');
      await b.tap('#submitReport');
      await wait(b,'roomNote','reported');
      await b.reload();
      await wait(b,'muteChat','Unmute');
      assert.equal(await b.innerText('#messages'),'');
      await b.tap('#muteChat');
      await wait(b,'messages','Nice / opening!');
      await b.tap('#enableText');
      await a.waitForSelector('#sendText',{state:'hidden'});
    }
    for(const p of pages) await usable(p);
    await b.use('#resign');
    await wait(b,'resign','Confirm');
    await b.use('#resign');
    for (const p of pages) await wait(p,'detail','resigned');
    await a.use('#rematch');
    await wait(b,'rematch','Accept');
    await b.use('#rematch');
    for (const p of pages) await wait(p,'round','Round 2');
    await wait(b,'connection','Your turn');
    if (id==='chess') {
      assert.equal(await a.locator('#board button').first().getAttribute('data-square'),'h1');
      await b.tap('[data-square=e2]'); await b.tap('[data-square=e4]');
      await wait(a,'detail','e4');
      await a.reload();
      await wait(a,'round','Round 2');
      await wait(a,'detail','e4');
    }
    await a.use('#leaveRoom');
    await a.use('#leaveRoom');
    await wait(b,'connection','Room closed');
    await b.use('#leaveRoom');
    await b.waitForSelector('#lobby');
    console.log(id,'matched, played, resigned, swapped sides and closed.');
  } finally {await Promise.all(pages.map(p=>p.context().close()));}
}
(async()=>{
  const browser=await chromium.launch({executablePath:existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined});
  try {
    for(const id of [...Object.keys(games),'four-in-a-row','sudoku','minesweeper','chess'])
      if(!process.env.ONLY||process.env.ONLY.split(',').includes(id))await game(browser,id);
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
