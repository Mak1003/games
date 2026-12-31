const playwright = require('playwright');
const engine = process.env.BROWSER || 'chromium';
const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const {catalog,library,puzzles}=require('../site/catalog');
const base=process.env.BASE_URL||'http://127.0.0.1:3000';
const errors=[];
async function suite(browser,phone,set){
  const label=phone?'phone':'desktop';
  const viewport=phone?{width:390,height:844}:{width:1366,height:900};
  const page=await browser.newPage({viewport,hasTouch:phone,isMobile:phone && engine!=='firefox',deviceScaleFactor:phone?2:1});
  // Exercise the games with a saved preference. tests/analytics.cjs covers first visits.
  await page.addInitScript(()=>localStorage.setItem('pixelrush-analytics','no'));
  const loc=q=>page.locator(q);
  const press=k=>page.keyboard.press(k);
  const use=b=>phone?b.tap():b.press('Enter');
  const hit=s=>use(loc(s));
  const choose=name=>use(page.getByRole('button',{name,exact:true}));
  const requests=[];
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>errors.push([label,page.url(),e.message]));
  page.on('request',r=>{
    if(new URL(r.url()).origin!==new URL(base).origin)errors.push(['external',r.url()]);
    if(r.url().endsWith('.wasm'))requests.push(new URL(r.url()).pathname);
  });
  page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])});
  page.on('dialog',async d=>{errors.push([label,d.message()]);await d.dismiss()});
  const go=async path=>{
    requests.length=0;
    await page.goto(base+path);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path+' overflow');
  };
  const cell=i=>loc('#board button').nth(i);
  async function reading(){
    await go('/');
    assert.match(await loc('.weekly').getAttribute('href'),/^\/games\/[a-z0-9-]+\/#practice$/);
    await hit('button.chip[data-cat="1"]');
    assert.ok(await loc('#reading').isHidden());
    await hit('button.chip[data-cat="0"]');
    await hit('#reading .heading a');
    await page.waitForURL(base+'/guides/');
    const articles=require('../scripts/articles.cjs').articles;
    assert.equal(await loc('.storyTile').count(),articles.length);
    for(const a of articles){
      await go(a.url);
      assert.equal(await loc('h1').textContent(),a.title);
      for(const summary of await loc('.answer summary').all()){
        await use(summary);
        assert.ok(await summary.evaluate(el=>el.parentNode.open));
      }
      for(const img of await loc('.story figure img').all()){
        await img.scrollIntoViewIfNeeded();
        await img.evaluate(el=>el.decode());
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),a.slug);
    }
    for(const id of ['ludo','pattern','gem-rush','sky-hop']){
      await go('/games/'+id+'/#practice');
      await hit('#practice summary');
      assert.ok(await loc('#practice details p').first().isVisible());
      await hit('.relatedReading');
      await page.waitForURL(/\/guides\/[a-z-]+\/$/);
    }
    console.log(label,'guide navigation, answers and screenshots passed');
  }
  async function categories(){
    await go('/games/');
    for(const cat of new Set(library.map(g=>g.cat))){
      const path='/games/'+cat.toLowerCase()+'/';
      await hit('.chips a[href="'+path+'"]');
      await page.waitForURL(base+path);
      assert.equal(await loc('.chips [aria-current]').textContent(),cat);
      const games=library.filter(g=>g.cat===cat);
      assert.deepEqual(await loc('#picks h3').allTextContents(),games.map(g=>g.name));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path);
    }
    await hit('#surprise');
    await page.waitForURL(url=>url.search==='?play'&&library.some(g=>g.cat==='Strategy'&&g.url===url.pathname));
    await hit('.browseLinks a:last-child');
    await page.waitForURL(base+'/games/strategy/');
    console.log(label,'category navigation passed');
  }
  async function branding(){
    await go('/');
    try{
      await page.evaluate(()=>document.fonts.ready);
      assert.deepEqual(await loc('.brand').allTextContents(),['PlayingMonkey','PlayingMonkey']);
      for(const width of (phone?[320,360,390]:[701,768,941,1001,1081,1161,1366])){
        await page.setViewportSize({...viewport,width});
        assert.ok(await page.evaluate(()=>{
          const rect=selector=>document.querySelector(selector).getBoundingClientRect();
          return rect('.tools').right<=rect('.top').right+1 &&
            rect('.brand').right<rect('.tools').left &&
            rect('nav a[href="/daily-run/"]').height<=rect('nav a[href="/"]').height+1;
        }),'Header at '+width+'px');
      }
    }finally{await page.setViewportSize(viewport)}
    console.log(label,'branding passed');
  }
  async function information(){
    await go('/');
    for (const [path,name] of [['contact','Contact us'],['privacy','Privacy'],['terms','Terms and conditions']]) {
      await hit('footer a[href="/'+path+'/"]');
      await page.waitForURL(base+'/'+path+'/');
      assert.equal(await loc('h1').innerText(),name);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path);
      if(path==='contact'){
        assert.match(await loc('.support').innerText(),/reports are public/);
        assert.equal(await loc('.support .primary').getAttribute('href'),'https://github.com/Mak1003/games/issues/new');
      }
    }
    await go('/404.html');
    assert.equal(await loc('meta[name=robots]').getAttribute('content'),'noindex');
    await hit('.lost .primary');
    await page.waitForURL(base+'/games/');
    assert.equal(await loc('#picks .card').count(),library.length);
    console.log(label,'support, privacy, terms and 404 recovery passed');
  }
  async function strategy(){
    const moves={
      checkers:[[40,33],[17,24]],
      reversi:[[19],[18]],
      gomoku:[[55],[0],[56],[1],[57],[2],[58],[3],[59]],
      'dots-and-boxes':[[1],[3],[9],[13],[19],[21],[11]]
    };
    const play=async indexes=>{
      for(const index of indexes)await hit('#board button:nth-child('+(index+1)+')');
    };
    for(const [id,sequence] of Object.entries(moves)){
      await go('/games/'+id+'/');
      await loc('#reset:enabled').waitFor();
      const board=await loc('#board').boundingBox();
      assert.ok(Math.abs(board.width-board.height)<2 && board.width>=(phone?325:600));
      await play(sequence[0]);
      await page.waitForFunction(()=>document.querySelector('#board .latest.s1'));
      await choose('2 players');
      if(phone)await page.emulateMedia({reducedMotion:'reduce'});
      for(const indexes of sequence)await play(indexes);
      if(id==='gomoku'){
        assert.equal(await loc('#turn').innerText(),'Amber wins');
        assert.equal(await loc('#board .winning').count(),5);
      }
      if(id==='dots-and-boxes'){
        assert.equal(await loc('.tally .s0 strong').innerText(),'2');
        assert.equal(await loc('#turn').innerText(),'Cyan to move');
      }
      if(phone){
        assert.equal(await loc('#table .sparkles').count(),0);
        await page.emulateMedia({reducedMotion:'no-preference'});
      }
      await choose('New game');
      assert.equal(await loc('#board .latest').count(),0);
      await hit('#expandBoard');
      await press('Escape');
      assert.equal(await loc('#expandBoard').getAttribute('aria-pressed'),'false');
      console.log(label,id,'computer, local play, reset and expanded layout passed');
    }
  }
  async function savedIds(){
    await go('/');
    const previous=await page.evaluate(()=>{
      const saved=localStorage.getItem('pixelrush');
      localStorage.setItem('pixelrush',JSON.stringify({saved:[58,65,66,99],best:{99:250}}));
      return saved;
    });
    try{
      await go('/favorites/');
      assert.deepEqual(await loc('#saved h3').allTextContents(),['Coconut Bank','Queen Grove']);
      await use(loc('#saved a[href="/games/queen-grove/"]'));
      await page.waitForURL(base+'/games/queen-grove/');
      assert.equal(await loc('#miniBest').textContent(),'Best 250');
      assert.equal(await loc('.game .favorite').getAttribute('aria-pressed'),'true');
    }finally{
      await page.evaluate(old=>old===null?localStorage.removeItem('pixelrush'):localStorage.setItem('pixelrush',old),previous);
    }
  }
  async function classics(){
    await go('/');
    assert.equal(await loc('#content .card').count(),library.length);
    await use(loc('#classics .favorite[data-fav="12"]'));
    await choose('Strategy');
    assert.equal(await loc('#content .card:visible').count(),library.filter(g=>g.cat==='Strategy').length);
    await choose('Puzzle');
    assert.equal(await loc('#content .card:visible').count(),library.filter(g=>g.cat==='Puzzle').length);
    await choose('All Games');
    assert.equal(await loc('#content .card:visible').count(),library.length);
    await press('/');
    for(const [query,n] of [['multiplayer',18],['4 players',7],['mini games',30],['bubble shooter',1]]){
      await loc('#search').fill(query);
      assert.equal(await loc('#results h3').count(),n,query);
    }
    await loc('#search').fill('untangle');
    assert.equal(await loc('#results h3').innerText(),'Untangle');
    await go('/favorites/');
    assert.equal(await loc('#saved h3').innerText(),'Chess');
    await go('/games/');
    assert.equal(await loc('#picks .card').count(),library.length);
    assert.deepEqual(requests,[]);
    const visit=async id=>{
      await go('/games/'+id+'/');
      await loc('#reset:enabled').waitFor();
      assert.equal(await loc('#board button').count(),id==='chess'?64:id==='four-in-a-row'?7:81);
    };
    const turn=()=>loc('#turn').innerText();
    await visit('chess');
    const square=s=>hit('[data-square='+s+']');
    await square('e2');
    assert.equal(await loc('.legal').count(),2);
    await square('e4');
    await page.waitForFunction(()=>document.querySelector('#turn').textContent==='White to move');
    await choose('2 players');
    for(const s of ['f2','f3','e7','e5','g2','g4','d8','h4'])await square(s);
    assert.equal(await turn(),'Black wins');
    assert.equal(await loc('#detail').innerText(),'Checkmate');
    await choose('New game');
    assert.equal(await turn(),'White to move');
    await visit('four-in-a-row');
    const drop=n=>phone?use(cell(n-1)):press(String(n));
    await drop(4);
    await loc('.coral').first().waitFor();
    await choose('2 players');
    for(const n of [1,2,1,2,1,2,1])await drop(n);
    assert.equal(await turn(),'Gold wins');
    assert.equal(await loc('.line').count(),4);
    await visit('sudoku');
    const {given,solution}=await page.evaluate(async()=>{
      const {solve}=await import('/vendor/sudoku-core/index.js');
      const given=[...document.querySelectorAll('#board button')].map(b=>+b.textContent||null);
      return {given,solution:solve(given).board};
    });
    const digit=n=>phone?choose(String(n)):press(String(n));
    for(let i=0;i<81;i++)if(!given[i]){
      await use(cell(i));await digit(solution[i]);
    }
    assert.equal(await turn(),'Puzzle solved!');
    await visit('minesweeper');
    const layout=await page.evaluate(()=>{
      let seed=17;
      Math.random=()=>(seed=seed*16807%2147483647)/2147483647;
      let map;
      do{map=window.minesweeper.generateMineArray({rows:9,cols:9,mines:10})}while(map[0][0]);
      seed=17;
      return map.flat();
    });
    await use(cell(0));
    if(phone)await choose('Flag');
    for(let i=0;i<81;i++)if(layout[i]){
      if(phone)await use(cell(i));else await cell(i).press('f');
    }
    if(phone)await choose('Reveal');
    for(let i=0;i<81;i++)if(!layout[i]&&!(await cell(i).getAttribute('class')))await use(cell(i));
    assert.equal(await turn(),'Field cleared!');
    console.log(label,'discovery and 4 classics passed');
  }
  let miniClock=false;
  async function mini(g){
    // Give every game the same input window even on busy mobile emulators.
    // These are the final tests in this tab and run after the multiplayer tables.
    if(!miniClock){
      const now=Date.now();
      await page.clock.install({time:now});
      await page.clock.pauseAt(now+60000);
      miniClock=true;
    }
    await go(g.url);
    await hit('#miniStart');
    assert.ok(await loc('#miniCover').isHidden(),g.id);
    const canvas=loc('#mini canvas');
    if(phone)await canvas.tap();
    else {await press('ArrowRight');await press('Enter');}
    await page.clock.runFor(100);
    assert.match(await loc('#miniInfo').textContent(),/pts/);
    assert.ok(await canvas.evaluate(c=>{
      const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      const pixels=new Uint32Array(data.buffer);
      const colors=new Set();
      for(let i=0;i<pixels.length;i+=191)colors.add(pixels[i]);
      return c.width*2===c.height*3&&colors.size>30;
    }),g.id);
    if(phone)await hit('#miniPause');else await press('p');
    assert.equal(await loc('#miniStart').textContent(),'Resume');
    await hit('#miniStart');await page.clock.runFor(50);await hit('#miniRestart');
    assert.ok(await loc('#miniCover').isHidden());
    console.log(label,g.id,'controls and restart passed');
  }
  async function newTable(g){
    await go(g.url);
    await choose('Pass & play');
    await use(loc('#board.groupBoard button:enabled').first());
    await choose('Online');
    await loc('#createRoom').waitFor();
    assert.ok(await loc('#findMatch').isVisible());
  }
  async function arcade(g){
    await go(g.url);
    assert.equal(await loc('.level').count(),5);
    await hit('#go');
    if(!await page.evaluate(()=>mode==='playing'))await use(loc('#overlay button').first());
    const canvas=loc('canvas');
    if(phone)await canvas.tap();else await press(g.i===7?'1':'Space');
    await page.waitForFunction(()=>mode==='playing'&&time>0);
    if(phone)await hit('#pause');else await press('p');
    assert.equal(await page.evaluate(()=>mode),'paused');
    const frame=await canvas.evaluate(el=>{
      // Drawing extra frames must not advance the seeded challenge.
      const random=rnd,before=[time,points,hp,progress,remaining];
      rnd=()=>{throw Error('Rendering consumed course randomness')};
      try{render();render()}finally{rnd=random}
      const {width:w,height:h}=el;
      const pixels=new Uint32Array(ctx.getImageData(0,0,w,h).data.buffer);
      const colors=new Set();
      for(let i=0;i<pixels.length;i+=401)colors.add(pixels[i]);
      return {w,h,colors:colors.size,before,after:[time,points,hp,progress,remaining]};
    });
    assert.deepEqual(frame.before,frame.after);
    assert.ok(frame.w>=720 && frame.w<=1440 && frame.w*5===frame.h*9 && frame.colors>100,
      'Missing or distorted arcade scene '+JSON.stringify(frame));
    await choose('Resume');
    await press('r');
    assert.equal(await page.evaluate(()=>mode),'playing');
    if(g.i===0)assert.equal(await page.evaluate(()=>goal),300);
    console.log(label,g.id||'climb','OK');
  }
  async function daily(){
    await go('/');
    const centered=await loc('.promo .primary').evaluate(async button=>{
      await document.fonts.ready;
      const box=button.getBoundingClientRect();
      const arrow=button.querySelector('svg').getBoundingClientRect();
      const label=document.createRange();
      label.selectNodeContents(button.firstChild);
      const text=label.getBoundingClientRect();
      const midY=r=>r.top+r.height/2;
      return Math.abs(midY(arrow)-midY(box))<1 && Math.abs(midY(text)-midY(box))<3
        && Math.abs((text.left-box.left)-(box.right-arrow.right))<2;
    });
    assert.ok(centered,'Daily Run text and arrow should be centered');
    await hit('.promo');
    await page.waitForURL(base+'/daily-run/');
    await hit('#edit');
    assert.equal(await loc('#lineup select').count(),3);
    await hit('#go');
    await choose('Start');
    await page.waitForFunction(()=>time>0);
    const end=await page.evaluate(()=>{
      // Bypass idle time but use the normal round transitions and score record.
      for(let i=0;i<3;i++){cancelAnimationFrame(frameId);time=20;finish()}
      return [mode,round,track.length];
    });
    assert.deepEqual(end,['ended',2,60]);
    console.log(label,'Daily Run OK');
  }
  async function puzzle(g){
    await go(g.url);
    await loc('.panel fieldset:enabled').waitFor({state:'attached'});
    const f=await (await loc('.boardArea iframe').elementHandle()).contentFrame();
    assert.equal(f.url(),'about:srcdoc');
    assert.equal(await f.evaluate(()=>puzzlePreferencesKey()),g.url+'board.html preferences');
    const c=f.locator('canvas');
    const b=await c.boundingBox();
    assert.ok(b.width>125&&b.height>125&&b.x>=0&&b.x+b.width<viewport.width+2);
    assert.deepEqual(requests,['/vendor/sgt/'+g.id+'.wasm']);
    assert.ok(await c.evaluate(canvas=>{
      const b=canvas.getBoundingClientRect();
      return [0.1,0.5,0.9].every(x=>document.elementFromPoint(b.x+b.width*x,b.y+0.92*b.height)===canvas);
    }),'Bottom row of '+g.id+' covered by another element');
    assert.ok(await c.evaluate(canvas=>{
      const pixels=new Uint32Array(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data.buffer);
      return pixels.some(p=>p!==pixels[0]);
    }));
    if(g.id==='net'){
      await c.focus();await press('/');await loc('#search').fill('cube');
      await loc('#results h3').first().waitFor();await press('Escape');await c.waitFor();
    }
    await c.evaluate(canvas=>{
      window.inputs=[];
      for(const name of ['mousedown','mouseup','keydown'])canvas.addEventListener(name,e=>window.inputs.push([name,e.button??e.key]));
    });
    if(g.id==='pegs'){
      const x=b.x+b.width/2,y=b.y+b.height/2;
      // Only Chromium exposes the touch drag protocol. Use a mouse for this one gesture elsewhere.
      if(phone && engine==='chromium'){
        const cdp=await page.context().newCDPSession(page);
        const send=(type,Y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:Y?[{x,y:Y}]:[]});
        await send('touchStart',y-b.height/4);await send('touchMove',y);await send('touchEnd');await cdp.detach();
      }else{
        await page.mouse.move(x,y-b.height/4);await page.mouse.down();await page.mouse.move(x,y,{steps:4});await page.mouse.up();
      }
      assert.ok(await loc('[data-command=undo]').isEnabled());
    }else if(phone)await c.tap();else await c.click();
    if(g.keypad)await hit('[data-key="1"]');
    if(g.modes.length>1){
      await hit('[data-mode="2"]');
      if(phone)await c.tap();else await c.click();
      await hit('[data-mode="0"]');
    }
    if(g.id==='flip'){
      assert.match(await loc('#progress').innerText(),/1/);
      await hit('[data-command=undo]');
      assert.match(await loc('#progress').innerText(),/0/);
      await hit('[data-command=redo]');
      assert.match(await loc('#progress').innerText(),/1/);
    }
    const input=await f.evaluate(()=>window.inputs);
    for(const type of ['mousedown','mouseup'])assert.equal(input.filter(([k])=>k===type).length,g.modes.length>1?2:1);
    if(g.modes.length>1)assert.ok(input.some(([k,v])=>k==='mousedown'&&v===2));
    if(g.keypad)assert.ok(input.some(([k,v])=>k==='keydown'&&v==='1'));
    await c.press('ArrowRight');
    const before=await f.locator('#permalink-desc').getAttribute('href');
    await c.press('n');
    assert.ok(await f.evaluate(()=>window.inputs.some(([type,key])=>type==='keydown' && key==='n')));
    if(g.id!=='pegs')await f.waitForFunction(previous=>
      document.querySelector('#permalink-desc').getAttribute('href')!==previous,before,{timeout:5000});
    await hit('[data-command=restart]');
    await hit('[data-command=new]');
    if(await loc('#preset').isVisible()){
      const idx=await loc('#preset').evaluate(s=>s.selectedIndex===0?1:0);
      await loc('#preset').selectOption({index:idx});
      assert.equal(await f.locator('input[name=preset]:checked').inputValue(),await loc('#preset').inputValue());
    }
    console.log(label,g.id,'OK');
  }
  async function check(title,action){
    if(process.env.ONLY&&!process.env.ONLY.split(',').includes(title))return;
    try{await action()}catch(e){
      console.error('FAIL',label,title,page.url(),e.message.slice(0,165));
      errors.push([label,title,e.message.slice(0,190)]);
    }
  }
  try{
    if(set===0){
      for(const g of [...catalog,{url:'/games/sky-hop/?mode=climb',i:12}])await check(g.id||'climb',()=>arcade(g));
      await check('reading',reading);
      await check('branding',branding);
      await check('info',information);
      await check('categories',categories);
      await check('daily',daily);
      await check('savedIds',savedIds);
      await check('classics',classics);
      await check('strategy',strategy);
      for(const g of library.filter(g=>g.pack))await check(g.id,()=>g.mini?mini(g):newTable(g));
    }else for(const g of puzzles)await check(g.id,()=>puzzle(g));
  }finally{await page.close()}
}
(async()=>{
  assert.ok(['chromium','firefox','webkit'].includes(engine));
  const executablePath=process.env[engine.toUpperCase()+'_PATH'] ||
    (engine==='chromium' && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  const browser=await playwright[engine].launch({executablePath,args:engine==='chromium'?['--disable-gpu']:[]});
  console.log(engine,browser.version());
  try{
    await Promise.all([0,1].flatMap(set=>[true,false].map(phone=>suite(browser,phone,set))));
    assert.deepEqual(errors,[]);
    console.log('Browser checks passed.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
