'use strict';
const assert=require('node:assert/strict');
const {library}=require('../site/catalog');
const {miniGame}=require('../site/minis/play.js');
const ids=library.filter(g=>g.mini).map(g=>g.id);
assert.equal(ids.length,30);
let seed=94810;
const rand=()=>(seed=seed*16807%2147483647)/2147483647;
const brush=Object.fromEntries(['box','line','poly','label','dot'].map(k=>[k,(...args)=>{
  if(args.some(x=>x==null||typeof x==='number'&&!Number.isFinite(x))||k==='dot'&&args[2]<0)
    throw Error('Bad drawing command '+k+': '+args.join(','));
}]));
const make=id=>miniGame(id,brush,()=>{},rand);
const arrows={L:'ArrowLeft',R:'ArrowRight',U:'ArrowUp',D:'ArrowDown'};
for(const id of ids)for(const reduced of [false,true]){
  brush.reduced=reduced;
  const m=make(id);
  m.paint();
  for(let i=0;i<1800&&!m.over;i++){
    const point={x:720*rand(),y:480*rand()};
    if(i%30===0){
      const k=['ArrowUp','ArrowRight',' ','1','z','ArrowLeft','ArrowDown','3'][Math.floor(rand()*8)];
      m.keys.add(k);
      m.down?.(point);
      if(!m.over)m.key?.(k);
    }
    if(i%30===5)m.move?.(point);
    if(i%30===9){m.up?.(point);m.keys.clear();}
    m.advance(1/60);
    if(i%25===0)m.paint();
  }
  m.paint();
  assert.ok(Number.isFinite(m.score),id);
  if(m.over){
    const before=[m.t,m.score,m.lives,m.over];
    m.advance(1/60);
    assert.deepEqual([m.t,m.score,m.lives,m.over],before);
  }
}
// All games should be playable before the first input arrives.
for(const id of ids){
  const m=make(id);
  for(let i=0;i<15;i++)m.advance(1/60);
  assert.equal(m.over,'',id);
}
// Play a shortest path on each dock. A wall, dead corner or bad reset fails the run.
const cargo=make('cargo-cove');
for(const path of ["RUURUULLLDD","RUULDDLUU","RDLUULDDRDRLL","RDDLUUURURDLLLULD"]){
  const before=cargo.score;
  for(const k of path)cargo.key(arrows[k]);
  assert.equal(cargo.score,before+100);
}
assert.equal(cargo.over,'All cargo delivered');
// A single mistake must replay the sequence and leave two lives.
const echo=miniGame('echo-lights',brush,()=>{},()=>0);
for(let i=0;i<160;i++)echo.advance(1/60);
echo.key('2');
assert.equal(echo.lives,2);
assert.equal(echo.over,'');
// Solve a fixed queen layout using the touch targets.
const queens=miniGame('queen-grove',brush,()=>{},()=>.25);
[0,4,7,5,2,6,1,3].forEach((col,row)=>queens.down({x:140+(col+.5)*55,y:20+(row+.5)*55}));
assert.equal(queens.over,'Eight safe queens');
assert.equal(queens.score,250);
console.log('30 mini games passed input and drawing checks, all four cargo docks and a queen board solved.');
