'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {allGames,catalog, classics, puzzles, library, gamesByNumber} = require('../site/catalog');
const root = path.resolve(__dirname, '../site');
function read(name) { return fs.readFileSync(path.join(root, name), 'utf8'); }
assert.deepEqual([catalog.length, classics.length, puzzles.length, library.length], [12,15,34,98]);
assert.equal(library.filter(g=>g.mini).length,30);
assert.equal(classics.filter(g=>g.engine==='party').length,7);
assert.equal(new Set(library.map(g=>g.name)).size,library.length);
assert.match(read('minis/LICENSE.txt'),/Permission is hereby granted/);
assert.equal(new Set(library.map(g=>g.url)).size,library.length);
const gameGrid = read('games/index.html');
for (const g of catalog.filter(g=>!g.replacement)) {
  const thumb = fs.readFileSync(path.join(root,g.thumb));
  assert.equal(thumb.toString('ascii',8,12), 'WEBP', g.id);
  assert.ok(thumb.length < fs.statSync(path.join(root,g.pic)).size, g.id+' thumbnail should be smaller');
  assert.ok(gameGrid.includes(g.thumb+' 380w, '+g.pic+' 760w'), g.id+' missing responsive cover');
}
const lessons=require('../scripts/lessons.cjs');
const {articles,sudoku}=require('../scripts/articles.cjs');
assert.deepEqual(Object.keys(lessons).sort(),allGames.map(g=>g.id).sort());
for(let part=0;part<4;part++)
  assert.equal(new Set(Object.values(lessons).map(entry=>entry[part])).size,allGames.length);
const hub=read('guides/index.html');
for(const a of articles){
  assert.ok(hub.includes('href="'+a.url+'"'));
  const html=read(a.url+'index.html');
  assert.ok(html.includes('"@type":"Article"') && html.includes('<h1>'+a.title+'</h1>'));
  assert.doesNotMatch(html,/src="\/(engine|runner|levels)\.js"/);
}
const solved=sudoku.map((row,i)=>i===0?'534678912':i===8?'345286179':row);
for(let i=0;i<9;i++){
  const digits=Array.from({length:9},(_,n)=>n);
  const box=digits.map(j=>solved[3*Math.floor(i/3)+Math.floor(j/3)][3*(i%3)+j%3]);
  for(const group of [[...solved[i]],solved.map(row=>row[i]),box])
    assert.equal(group.sort().join(''),'123456789');
  assert.ok([...sudoku[i]].every((d,j)=>d==='.' || d===solved[i][j]));
}
for (const [i,g] of allGames.entries()) {
  assert.equal(g.i, i<58 ? i : i+8, 'Preserve existing save IDs');
  assert.equal(gamesByNumber.get(g.i),g);
  const page = read(g.url+'index.html');
  assert.ok(page.includes('src="/screen.js"') && page.includes('href="/screen.css"'),g.id);
  const screenButton=g.partner?'expandGuest':g.mini?'miniFull':g.group||g.duel?'expandBoard':'full';
  assert.equal(page.includes('id="'+screenButton+'"'),g.id!=='openfront',g.id);
  assert.match(page,/id="practice"[^]*<details class="answer">/);
  assert.ok(page.includes(lessons[g.id][0]) && page.includes(lessons[g.id][2]),g.id);
  if(i<12) assert.equal(page.match(/<th scope="row">/g).length,5);
  for (const part of ['How to play '+g.name, g.controls, g.tips, '"@type":"VideoGame"'])
    assert.ok(page.includes(part), g.id+' missing '+part);
  if(g.replacement){
    assert.ok(!gameGrid.includes(g.url) && !read('index.html').includes(g.url));
    assert.ok(page.includes('content="noindex"') && page.includes('/games/'+g.replacement+'/'));
    continue;
  }
  if(g.partner){
    assert.ok(read(g.pic).includes('<title>'+g.name+'</title>'));
    assert.ok(page.includes('href="'+g.partner+'"') && page.includes('src="/partners/play.js"'));
    assert.equal(page.includes('id="loadGuest"'),g.id!=='openfront');
    assert.ok(!page.includes('src="/engine.js"'));
  }else if(g.pack){
    const svg=read(g.pic);
    assert.ok(svg.startsWith('<svg ')&&svg.includes('<title>'+g.name+'</title>'));
    assert.doesNotMatch(svg,/NaN|Infinity|undefined|<script|href=/);
    assert.ok(page.includes('href="/minis/LICENSE.txt"'));
    assert.ok(page.includes(g.mini?'src="/minis/play.js"':'id="onlinePanel"'));
    assert.ok(gameGrid.includes(g.pic));
  }else assert.equal(fs.readFileSync(path.join(root,g.pic)).toString('ascii',8,12), 'WEBP');
}
for (const entry of fs.readdirSync(root,{recursive:true})) {
  if (!entry.endsWith('.html')) continue;
  const page = read(entry);
  // Embedded puzzle documents have their own board titles.
  if (path.basename(entry) !== 'board.html') {
    assert.match(page, /<title>[^<]+ \| PlayingMonkey<\/title>/, entry);
    assert.match(page, /property="og:site_name" content="PlayingMonkey"/, entry);
    assert.ok(page.includes('rel="icon" href="/assets/playing-monkey.svg"'), entry);
  }
  assert.doesNotMatch(page, /PixelRush/, entry);
  assert.doesNotMatch(page, /Download source|github\.com\/Mak1003\/games\/archive\//i, entry);
  for (const [,link] of page.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const url = new URL(link, 'http://localhost/'+entry);
    if (url.origin !== 'http://localhost') continue;
    const file = path.join(root, url.pathname, url.pathname.endsWith('/') ? 'index.html' : '');
    assert.ok(fs.existsSync(file), entry+' missing '+link);
  }
  assert.doesNotMatch(page, /<(?:iframe|script|img)\b[^>]*src="https?:/i);
}
assert.match(read('favorites/index.html'), /noindex/);
for (const url of [...catalog.map(g=>g.url),'/daily-run/']) {
  const page=read(url+'index.html');
  assert.ok(page.includes('src="/motion.js"') && page.indexOf('/motion.js') < page.indexOf('/engine.js'),url);
}
for (const g of puzzles)
  assert.ok(WebAssembly.validate(fs.readFileSync(path.join(root,'vendor/sgt/'+g.id+'.wasm'))),g.id);
console.log('Verified catalog, local links, artwork, player instructions and WebAssembly.');

// Evaluate the same mission code loaded by the game pages.
const levels = read('levels.js');
function environment() {
  const ctx = vm.createContext({matchMedia:()=>({matches:true}), state:{best:{}}, game:{i:0},
    runner:false, hp:0, mix:false, climb:false});
  vm.runInContext(levels,ctx);
  return ctx;
}
const rules=environment();
function bounds(i,field,expected,runner=false) {
  rules.game.i=i;
  rules.runner=runner;
  const result=expected.map((_,level)=>vm.runInContext('tier='+level+';setBounds();'+field,rules));
  assert.deepEqual(result,expected);
}
bounds(0,'goal',[300,300,300,300,300],true);
bounds(1,'goal',[1150,1400,1700,2050,2450]);
bounds(1,'remaining',[19,20,21,22,23]);
bounds(7,'hp',[3,3,3,2,2]);
bounds(9,'hp',[9,10,11,12,10]);
console.log('Mission targets, moves, hearts and misses passed.');

// Run real fixed steps and stage transitions. Expose gate positions only in this
// test context. The pilot can only press jump. It cannot set velocity or height.
const engine=read('engine.js');
function block(start,end) {
  const a=engine.indexOf(start), b=engine.indexOf(end,a);
  assert.ok(a>=0 && b>a,start);
  return engine.slice(a,b);
}
const pilot = new vm.Script([
  block('function randomGenerator(', 'const validSeed'),
  block('function simulationStep()', 'function loop('),
  block('// Shadow Dash', '// Canyon Loop').replace('return {','return { observe:()=>({jumps, obstacles}),'),
  `const clamp=(x,min,max)=>Math.min(max,Math.max(x,min));
  const rnd=randomGenerator(seed), int=n=>Math.floor(rnd()*n);
  const logic=games[2](), track=[], round=0, total=0, encodedLimit=600;
  let points=0, time=0, hurt=0, chain=0, followUp=-1;
  function score(n){points+=n}
  function hit(){throw Error('Collision on course '+seed+' stage '+(tier+1)+' at '+time)}
  stageRecord=recordFor(game.i);
  setBounds();
  for(let frame=0;frame<18000 && !lap;frame++) {
    const {jumps,obstacles}=logic.observe();
    const [first,second]=obstacles.filter(p=>!p.done);
    const speed=368+tempo*58;
    if(frame===followUp) logic.press();
    if(!jumps && first && (first.x-124)/speed <= (first.h>=130 ? .47 : .35)) {
      logic.press();
      if(first.h>=130)followUp=frame+11;
      else if(second && (second.x-first.x)/speed < .6)followUp=frame+25;
    }
    simulationStep();
  }
  stageRecord.cleared;`
].join('\n'));
for (let seed=1;seed<=10;seed++) {
  const ctx=environment();
  Object.assign(ctx,{game:{i:2},seed,games:[],save(){},beep(){}});
  assert.equal(pilot.runInContext(ctx,{timeout:5000}),5);
}
console.log('Shadow Dash pilot cleared five stages without collisions on 10 seeded courses.');
