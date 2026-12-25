// Run against a disposable local server. Exercise the non-opening side in every mode.
const assert=require('node:assert/strict');
const {existsSync}=require('node:fs');
const {chromium}=require('playwright');
const url=process.env.BASE_URL||'http://127.0.0.1:3000';
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname));
(async()=>{
  const {sides}=await import('../site/classics/strategy.js');
  const browser=await chromium.launch({executablePath:existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined});
  const errors=[];
  try{
    const pages=await Promise.all([320,1280].map(async width=>{
      const phone=width===320;
      const p=await browser.newPage({viewport:{width,height:820},isMobile:phone,hasTouch:phone});
      p.on('pageerror',err=>errors.push(err.message));
      p.setDefaultTimeout(20000);
      p.use=selector=>phone?p.tap(selector):p.press(selector,'Enter');
      return p;
    }));
    for(const [game,[first,second]] of Object.entries(sides)){
      await Promise.all(pages.map(async p=>{
        await p.goto(url+'/games/'+game+'/');
        const choose=name=>p.use('.colourRow:first-child button[aria-label="'+name+'"]');
        await p.waitForSelector('#reset:enabled');
        if(!['sudoku','minesweeper'].includes(game)){
          await choose(second);
          await p.locator('#turn',{hasText:second+' to move'}).waitFor();
          if(game==='chess')assert.equal(await p.getAttribute('#board button','data-square'),'h1');
          await p.use('.choices button:nth-child(2)');
          await choose(first);
          await choose(second);
          assert.deepEqual(await p.locator('.colourValue').allTextContents(),[second,first]);
          assert.equal(await p.innerText('#turn'),first+' to move');
          if(game==='checkers'){
            const square=i=>'#board button:nth-child('+(i+1)+')';
            for(const i of [42,35,19,28,51,42,12,19,35,26,19,33])await p.use(square(i));
            // The same piece must continue over 42 to 51 without another tap.
            assert.ok(await p.locator(square(51)+'.s1.latest').count());
            assert.ok(await p.locator(square(42)+'.vacant').count());
            assert.equal(await p.innerText('#turn'),first+' to move');
          }
        }else assert.equal(await p.locator('.colourRow').count(),0);
        await p.use('.choices button:last-child');
        await choose(second);
        assert.equal(await p.innerText('.colourValue'),second);
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),game+' overflows');
        if(process.env.SHOTS && game==='chess')await p.locator('#table').screenshot({path:process.env.SHOTS+'/'+p.viewportSize().width+'.png'});
        await choose(second);
        assert.equal(await p.innerText('.colourValue'),'Any');
      }));
      console.log(game,'keyboard, touch and colour selection passed');
    }
    // Host allows either side. Guest asks for White and opens before the next poll.
    const [host,guest]=pages;
    await host.goto(url+'/games/chess/');
    await host.use('.choices button:last-child');
    await host.use('#createRoom');
    await host.waitForSelector('#codeText');
    await guest.goto(host.url());
    await guest.use('.colourRow [aria-label="White"]');
    await guest.use('#joinRoom button');
    await guest.locator('#connection',{hasText:'White · Your turn'}).waitFor();
    for(const sq of ['e2','e4'])await guest.use('[data-square='+sq+']');
    await host.locator('#detail',{hasText:'e4'}).waitFor();
    assert.equal(await host.getAttribute('#board button','data-square'),'h1');
    assert.equal(await host.innerText('#connection'),'Black · Your turn');
    await host.reload();
    await host.locator('#detail',{hasText:'e4'}).waitFor();
    assert.equal(await host.getAttribute('#board button','data-square'),'h1');
    assert.deepEqual(errors,[]);
    console.log('Guest opened as White and the flexible host restored Black after refresh.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
