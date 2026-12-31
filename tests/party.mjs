import assert from 'node:assert/strict';
import {api} from './phase2b.mjs';
import {memoryStore} from '../scripts/memory-store.mjs';
import {latest} from '../server/snapshots.mjs';
import {advanceParty,botMove,newParty,partyGames,partyView,withdraw} from '../site/classics/party.js';

let seed=41;
const rand=n=>Math.floor((seed=seed*16807%2147483647)*n/2147483647);
// Leaving with the last unfilled basket ends the market immediately.
{
  const p=newParty('market-mix',3,rand);
  for(let i=0;i<17;i++)assert.ok(advanceParty(p,0,rand));
  assert.equal(p.winner,null);
  assert.ok(withdraw(p,2,rand));
  assert.ok([-1,0,1].includes(p.winner));
}
for(const game of partyGames){
  for(const size of [2,3,4])for(let test=0;test<20;test++){
    const p=newParty(game,size,rand);
    for(let count=0;p.winner===null;count++){
      assert.ok(count<2500,game+' stalled');
      if(size>2&&test%2&&count===5)withdraw(p,p.turn,rand);
      assert.ok(!p.out.includes(p.turn));
      const v=partyView(p,p.turn);
      assert.ok(advanceParty(p,botMove(v,rand),rand));
      if(p.hands)assert.equal(new Set([...p.hands.flat(),...p.deck,...p.discard,p.top]).size,52);
    }
    assert.ok(p.winner>=-1&&p.winner<size&&!p.out.includes(p.winner));
  }
  console.log(game,'finished 60 seeded games across all sizes, including withdrawals.');
}
{
  const p=newParty('ludo',4);
  const roll=n=>advanceParty(p,'roll',()=>n-1);
  assert.equal(advanceParty(p,0),false);
  roll(6);
  assert.equal(roll(1),false);
  advanceParty(p,0);
  assert.equal(p.turn,0);
  p.pawns[1][0]=40;
  roll(1);
  assert.equal(p.roll,0);
  assert.equal(p.last.automatic,true);
  assert.equal(p.pawns[0][0],1);
  assert.equal(advanceParty(p,0),false);
  assert.equal(p.pawns[1][0],-1);
  assert.equal(p.turn,0);
  p.pawns[0]=[6,56,56,56];
  p.pawns[1][0]=47;
  roll(2);
  assert.equal(p.pawns[0][0],8);
  assert.equal(p.pawns[1][0],47); // star
  assert.equal(p.turn,1);
  p.pawns[1]=[54,56,56,56];
  roll(4);
  assert.equal(p.turn,2);
  p.pawns[2]=[55,56,56,56];
  roll(1);
  assert.equal(p.winner,2);
  assert.equal(roll(1),false);
  for(const n of [1,2,3,4,5,6]){
    const home=newParty('ludo',2);
    home.pawns[0]=[56,56,56-n,55];
    advanceParty(home,'roll',()=>n-1);
    if(n===1){
      assert.equal(home.roll,1);
      assert.ok(advanceParty(home,2));
    }
    assert.equal(home.pawns[0][2],56);
    assert.equal(home.winner,null);
    assert.equal(home.turn,0);
    assert.equal(home.roll,0);
    assert.ok(advanceParty(home,'roll',()=>0));
    assert.equal(home.winner,0);
  }
  const q=newParty('ludo',2);
  q.pawns[0]=[-1,17,-1,-1];
  advanceParty(q,'roll',()=>5);
  assert.equal(q.roll,6,'moving or releasing is a real choice');
  assert.ok(advanceParty(q,1));
  advanceParty(q,'roll',()=>2);
  assert.equal(q.pawns[0][1],26);
  assert.equal(q.turn,1);
  console.log('Automatic moves, legal choices, exact home bonuses and final win passed.');
  const s=newParty('snakes-and-ladders',3);
  advanceParty(s,'roll',()=>2);
  assert.equal(s.places[0],22);
  s.places[1]=94;
  advanceParty(s,'roll',()=>0);
  assert.equal(s.places[1],73);
  s.places[2]=99;
  advanceParty(s,'roll',()=>4);
  assert.equal(s.places[2],99);
  assert.equal(s.turn,0);
  s.places[0]=94;
  assert.ok(advanceParty(s,'roll',()=>5));
  assert.equal(s.winner,0);
  assert.equal(advanceParty(s,'roll'),false);
}
{
  const store=memoryStore(),call=api(store,'memory-match');
  await api(store,'chess')('a','create',null,{capacity:4},400);
  await call('a','create',null,{capacity:5},400);
  const {code}=await call('a','create',null,{capacity:4});
  await call('a','move',code,{ply:0,move:0},409);
  await call('b','join',code);
  await call('c','join',code);
  await call('b','leave',code);
  assert.equal((await call('a','sync',code)).taken,2);
  assert.equal((await call('b','join',code)).seat,1);
  const race=await Promise.allSettled(['d','e'].map(p=>call(p,'join',code)));
  const last=race.findIndex(r=>r.status==='fulfilled');
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  const seats=['a','b','c',['d','e'][last]];
  await call(['e','d'][last],'join',code,{},409);
  let state=await call('a','sync',code,{pulse:true});
  assert.ok(state.party.faces.every(n=>n===null));
  assert.equal(state.party.layout,undefined);
  await call('b','move',code,{ply:0,move:0},409);
  for(const p of seats.slice(0,3))await call(p,'consent',code,{enabled:true});
  await call('c','chat',code,{text:'Hello'},403);
  await call(seats[3],'consent',code,{enabled:true});
  const msg=await call('c','chat',code,{text:'Hello'});
  const id=msg.messages.at(-1).id;
  await call('a','report',code,{id,reason:'Spam'});
  const {room}=await latest(store,code);
  assert.equal((await store.get('reports/'+code+'/'+id)).reported,room.players[2]);
  const layout=room.party.layout;
  for(let i=0;i<8;i++){
    for(const move of i===7?[layout.indexOf(i)]:[layout.indexOf(i),layout.lastIndexOf(i)]){
      state=await call('a','move',code,{move,ply:state.moves.length});
      assert.equal(state.party.faces.filter(n=>n!==null).length,state.moves.length+Number(i===7));
    }
  }
  assert.equal(state.moves.length,15);
  assert.equal(state.party.last.automatic,true);
  assert.equal(state.party.scores[0],8);
  assert.equal(state.party.winner,0);
  for(const p of seats.slice(0,3))assert.equal((await call(p,'rematch',code)).round,1);
  const again=await call(seats[3],'rematch',code);
  assert.equal(again.round,2);
  assert.equal(again.seat,2);
  assert.deepEqual(again.messages,[]);
  assert.equal((await call('b','sync',code)).seat,0);
}
{
  const call=api(memoryStore(),'crazy-eights');
  const {code}=await call('a','find',null,{capacity:4});
  assert.notEqual((await call('b','find',null,{capacity:3})).code,code);
  const joined=await Promise.all(['c','d','e'].map(p=>call(p,'find',null,{capacity:4})));
  assert.ok(joined.every(r=>r.code===code));
  const state=await call('a','sync',code),v=state.party;
  assert.equal(v.hand.length,5);
  assert.equal(v.deck??v.hands??v.discard,undefined);
  const other=await call('c','sync',code);
  assert.ok(other.party.hand.every(card=>!v.hand.includes(card)));
  await call('a','move',code,{ply:0,move:{card:other.party.hand[0]}},422);
  await call('a','move',code,{ply:0,move:botMove(v,rand)});
  const left=await call('a','leave',code);
  assert.deepEqual(left.party.hand,[]);
  assert.ok(!left.done);
  await call('c','resign',code);
  await call('c','leave',code);
  const win=await call('d','resign',code);
  assert.equal(win.party.winner,(await call('e','sync',code)).seat);
}
for(const game of partyGames){
  const call=api(memoryStore(),game);
  await call('a','create',null,{colour:4},400);
  const {code}=await call('a','create',null,{capacity:3,colour:3});
  await call('b','join',code,{colour:3},409);
  await call('b','join',code,{colour:0});
  await call('b','leave',code);
  await call('d','join',code,{colour:0});
  const joined=await call('c','join',code,{colour:2});
  assert.deepEqual(joined.party.colours,[3,0,2,1]);
  assert.equal((await call('a','sync',code)).party.colours[0],3);
  const queue=await call('a','find',null,{colour:1});
  await call('b','find',null,{colour:1},409);
  const other=await call('b','find',null,{colour:3});
  assert.equal(other.code,queue.code);
  assert.deepEqual(other.party.colours.slice(0,2),[1,3]);
  if(game!=='ludo')continue;
  await call('a','move',code,{move:6,ply:0},422);
  const state=await call('a','move',code,{move:'roll',ply:0});
  assert.ok(state.party.last.die>=1&&state.party.last.die<=6);
  assert.deepEqual((await call('a','sync',code)).party,state.party);
  await call('a','move',code,{move:'roll',ply:0},409);
}
console.log('Group seating, matchmaking, rejoin, private cards, consent, reports and rotating rematches passed.');

// Drive server matches using only the state available to the current seat.
for(const game of partyGames){
  const call=api(memoryStore(),game);
  const {code}=await call('a','create',null,{capacity:4,colour:3});
  let state;
  for(const p of 'bcd')state=await call(p,'join',code);
  while(!state.done){
    assert.ok(state.moves.length<5000);
    const next='abcd'[state.party.turn];
    if(state.seat!==state.party.turn)state=await call(next,'sync',code,{revision:state.revision});
    state=await call(next,'move',code,{revision:state.revision,ply:state.moves.length,move:botMove(state.party)});
  }
  for(const p of 'abcd'){
    const result=await call(p,'sync',code);
    assert.equal(result.party.winner,state.party.winner);
    assert.ok(result.done);
    const after=await call(p,'rematch',code);
    if(p==='d'){
      assert.equal(after.round,2);
      const host=await call('a','sync',code);
      assert.equal(host.seat,3);
      assert.equal(host.party.colours[host.seat],3);
    }
  }
  console.log(game,'full four-seat API match and rematch passed in',state.moves.length,'actions');
}
