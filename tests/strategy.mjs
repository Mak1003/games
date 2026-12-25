import assert from 'node:assert/strict';
import {advance,playTurn,position,legal,choose,scores,games} from '../site/classics/strategy.js';
import {memoryStore} from '../scripts/memory-store.mjs';
import {api} from './phase2b.mjs';

const check=position('checkers');
check.cells.fill(0);
for(const i of [40,44])check.cells[i]=1;
for(const i of [33,19,17])check.cells[i]=2;
check.cells[8]=2;
assert.deepEqual(legal(check),[40*64+26]);
const forced=structuredClone(check);
assert.ok(playTurn(forced,40*64+26));
assert.deepEqual(forced.followUps,[26*64+12]);
assert.equal(forced.cells[12],1);
assert.equal(forced.turn,1);
const branching=structuredClone(check);
branching.cells[8]=0;
assert.ok(playTurn(branching,40*64+26));
assert.equal(branching.turn,0);
assert.equal(branching.chain,26);
assert.deepEqual(branching.followUps,[]);
assert.equal(legal(branching).length,2);
assert.ok(advance(check,40*64+26));
assert.equal(check.chain,26);
assert.equal(check.turn,0);
assert.ok(!advance(check,44*64+35));
assert.ok(advance(check,26*64+12));
assert.equal(check.turn,1);
assert.equal(check.chain,null);
const king=position('checkers');
king.cells.fill(0);
king.cells[17]=1;king.cells[10]=king.cells[12]=2;
assert.ok(advance(king,17*64+3));
assert.equal(king.cells[3],3);
assert.equal(king.turn,1);
king.turn=0;
assert.ok(advance(king,3*64+21));
assert.equal(king.winner,0);

const rev=position('reversi');
assert.deepEqual(legal(rev),[19,26,37,44]);
assert.ok(advance(rev,19));
assert.deepEqual(scores(rev),[4,1]);
rev.cells.fill(1);rev.cells[0]=rev.cells[7]=0;rev.cells[1]=rev.cells[6]=2;rev.turn=0;
const autoPass=structuredClone(rev);
assert.ok(playTurn(autoPass,0));
assert.deepEqual(autoPass.followUps,[7]);
assert.equal(autoPass.winner,0);
assert.ok(advance(rev,0));
assert.equal(rev.turn,0);
assert.ok(advance(rev,7));
assert.equal(rev.winner,0);

const dots=position('dots-and-boxes');
for(const move of [1,3,9,13,19,21,11])assert.ok(advance(dots,move));
assert.equal(dots.turn,0);
assert.deepEqual(scores(dots),[2,0]);
assert.ok(!advance(dots,11));
const finalEdges=position('dots-and-boxes');
finalEdges.cells=finalEdges.cells.map((_,i)=>i%2 && i!==1 && i!==79?1:0);
assert.ok(playTurn(finalEdges,1));
assert.deepEqual(finalEdges.followUps,[79]);
assert.equal(finalEdges.winner,0);
const gomoku=position('gomoku');
for(const i of [9,10,11,12,13])gomoku.cells[i]=1;
assert.ok(advance(gomoku,14));
assert.equal(gomoku.winner,null);
for(const stride of [1,10,11,12]){
  const five=position('gomoku');
  for(let j=0;j<4;j++)five.cells[5+stride*j]=1;
  assert.ok(legal(five).includes(choose(five)));
  assert.ok(advance(five,5+stride*4));
  assert.equal(five.winner,0);
  assert.equal(five.line.length,5);
}

for(const id of games){
  const call=api(memoryStore(),id);
  const invite=await call('c','create');
  const joined=await call('d','join',invite.code);
  const open=choose(joined.strategy);
  const first=await call('c','move',invite.code,{move:open,ply:0});
  assert.equal(first.moves[0],open);
  assert.deepEqual((await call('d','sync',invite.code)).strategy,first.strategy);
  await call('d','chat',invite.code,{index:1});
  assert.equal((await call('c','sync',invite.code)).messages[0].text,'Nice move!');
  await call('c','leave',invite.code);
  const {code}=await call('a','find');
  let r=await call('b','find');
  assert.equal(r.code,code);
  const p=position(id);
  await call('b','move',code,{ply:0,move:legal(p)[0]},409);
  await call('a','move',code,{ply:0,move:99999},422);
  await call('a','move',code,{ply:0,move:{cells:[]}},422);
  let seed=14,extra=0;
  while(!r.done){
    const ply=r.moves.length;
    assert.ok(ply<500);
    const player=p.turn?'b':'a';
    const options=legal(p);
    const move=id==='dots-and-boxes'&&ply<7?[1,3,9,13,19,21,11][ply]:options[(seed=seed*16807%2147483647)%options.length];
    const prev=p.turn;
    assert.ok(playTurn(p,move));
    r=await call(player,'move',code,{move,ply,revision:r.revision});
    assert.deepEqual(r.strategy,p);
    if(!r.done&&p.turn===prev){
      extra++;
      await call(player==='a'?'b':'a','move',code,{ply:ply+1,move:legal(p)[0]},409);
    }
  }
  if(id==='dots-and-boxes')assert.ok(extra>0);
  assert.notEqual(p.winner,null);
  assert.deepEqual((await call('b','sync',code)).strategy,p);
  await call('a','rematch',code);
  r=await call('b','rematch',code);
  assert.equal(r.seat,0);
  assert.deepEqual(r.strategy,position(id));
  await call('b','move',code,{move:legal(r.strategy)[0],ply:0,round:1},409);
  console.log(id,'online match finished, extra turns:',extra,'· clean rematch passed');
}
