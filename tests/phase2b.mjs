import assert from 'node:assert/strict';
import {memoryStore} from '../scripts/memory-store.mjs';
import {handleRoom} from '../server/rooms.mjs';
import {latest,expire,lifetime} from '../server/snapshots.mjs';
import {solve} from '../site/vendor/sudoku-core/index.js';

export function api(store,game) {
  return async (player,action,code,extra={},expected=200)=>{
    const req=new Request('https://arcade.example/api/rooms',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({token:player.repeat(48),game,action,code,...extra})});
    const response=await handleRoom(req,()=>store);
    const data=await response.json();
    assert.equal(response.status,expected,action+' '+data.error);
    assert.doesNotMatch(JSON.stringify(data),/"(solution|mines|reportedKey|players|token)":/);
    return data;
  };
}

export async function queueChecks(store) {
  const call=api(store,'four-in-a-row');
  const search=await call('a','find');
  assert.ok(search.random && !search.joined);
  assert.equal((await call('a','find')).code,search.code);
  await call('b','join',search.code,{},409);
  await call('a','leave',search.code);
  const second=await call('b','find');
  assert.notEqual(second.code,search.code);
  const results=await Promise.all(['c','d'].map(p=>call(p,'find')));
  assert.equal(results.filter(r=>r.joined).length,1);
  assert.equal(results.find(r=>r.joined).code,second.code);
  assert.ok((await call('b','sync',second.code,{pulse:true})).joined);
  assert.equal((await call('e','find')).code,results.find(r=>!r.joined).code);
  const solo=await api(store,'chess')('a','find');
  assert.equal(solo.joined,false);
  return solo;
}

async function check() {
  const store=memoryStore();
  const ticket=await queueChecks(store);
  const call=api(store,'chess');
  const {code,expires}=await call('1','create');
  await call('1','resign',code,{},400);
  await call('2','join',code,{pulse:true});
  assert.equal((await call('1','sync',code,{pulse:true})).peer,'online');
  await call('3','resign',code,{},403);
  await call('1','rematch',code,{},400);
  await call('1','chat',code,{text:'hello'},403);
  await call('1','consent',code,{enabled:true});
  await call('2','chat',code,{text:'hello'},403);
  await call('2','consent',code,{enabled:true});
  for (const text of ['','<b>hi</b>','www.example.com','me@example.com','123 456 789','a'.repeat(121)])
    await call('1','chat',code,{text},400);
  const sent=await call('1','chat',code,{text:'  Good match  '});
  const id=sent.messages[0].id;
  await call('1','chat',code,{text:'flood'},429);
  const report={id,reason:'Spam',text:'fake'};
  await call('1','report',code,report,400);
  await call('3','report',code,report,403);
  await call('2','report',code,report);
  await call('2','report',code,report);
  assert.equal((await store.get('reports/'+code+'/'+id)).message.text,'Good match');
  await call('1','consent',code,{enabled:false});
  await call('2','chat',code,{text:'hello'},403);
  const loss=await call('2','resign',code);
  assert.ok(loss.done && loss.resigned===1);
  await call('1','move',code,{ply:0,move:'e2e4'},409);
  const offered=await call('1','rematch',code);
  assert.equal(offered.revision,(await call('1','rematch',code)).revision);
  const next=await call('2','rematch',code);
  assert.deepEqual([next.round,next.seat,next.moves,next.messages,next.expires],[2,0,[],[],expires]);
  assert.equal((await call('1','sync',code)).seat,1);
  await call('2','resign',code,{round:1},409);
  await call('2','move',code,{ply:0,move:'e2e4'},409);
  await call('2','move',code,{ply:0,move:'e2e4',round:2});
  const now=Date.now;
  try {
    Date.now=()=>now()+65000;
    await call('a','sync',ticket.code,{},404);
    assert.equal((await call('2','sync',code,{pulse:true})).peer,'away');
    const fresh=await call('b','find');
    assert.notEqual(fresh.code,ticket.code);
  } finally {Date.now=now;}
  await expire(store,now()+lifetime+10000);
  assert.equal((await store.list({prefix:'live/'})).blobs.length,0);
  assert.equal((await store.list({prefix:'reports/'})).blobs.length,1);
  await expire(store,now()+8*86400000);
  assert.equal((await store.list({prefix:'reports/'})).blobs.length,0);

  for (const name of ['sudoku','minesweeper']) {
    const play=api(store,name);
    let room=await play('a','create');
    const code=room.code;
    await play('b','join',code);
    const move=async (cell,digit,expected=200)=>{
      const ply=room.moves.length;
      const r=await play(ply%2?'b':'a','move',code,{ply,move:{cell,digit}},expected);
      if (expected===200) room=r;
    };
    await move(99,1,422);
    if (name==='sudoku') {
      const clues=room.puzzle.cells, answer=solve(clues).board;
      await move(clues.findIndex(Boolean),1,422);
      const first=clues.indexOf(null);
      await move(first,answer[first]%9+1);
      assert.equal(room.puzzle.cells[first],null);
      for (const [i,n] of clues.entries()) if(!n) await move(i,answer[i]);
      assert.deepEqual(room.puzzle.cells,answer);
      assert.equal(room.puzzle.scores[0]+room.puzzle.scores[1],clues.filter(n=>!n).length);
    } else {
      await move(40);
      assert.ok(room.puzzle.cells[40]>=0);
      await move(40,undefined,422);
      const {room:{puzzle:{mines}}}=await latest(store,code);
      assert.equal(mines.length,10);
      assert.ok(!mines.includes(40));
      await move(mines[0]);
      assert.equal(room.puzzle.winner,0);
    }
    assert.equal(room.done,true);
    await play('a','rematch',code);
    room=await play('b','rematch',code);
    assert.deepEqual(room.puzzle.scores,[0,0]);
    assert.equal(room.seat,0);
  }
  console.log('Phase 2B queue races, presence, consent, abuse reports, retention, rematches and both puzzle finishes passed.');
  // A fixed side controls move authority, independent of who created the room.
  for(const game of ['chess','four-in-a-row','sudoku','minesweeper','checkers','reversi','gomoku','dots-and-boxes']){
    const call=api(memoryStore(),game);
    for(const colour of [-1,2,'1',null])await call('a','create',null,{colour},400);
    const host=await call('a','create',null,{colour:1});
    const {code}=host;
    assert.equal(host.seat,1);
    assert.equal(host.joined,false);
    await call('b','join',code,{colour:1},409);
    assert.equal((await call('b','join',code,{colour:0})).seat,0);
    assert.equal((await call('a','join',code,{colour:0})).seat,1);
    await call('a','move',code,{ply:0,move:0},409);
    if(game==='chess')await call('b','move',code,{ply:0,move:'e2e4'});
    await call('a','resign',code);
    await call('b','rematch',code);
    assert.equal((await call('a','rematch',code)).seat,0);
    const flexible=await call('c','find');
    const guest=await call('d','find',null,{colour:0});
    assert.equal(guest.code,flexible.code);
    assert.equal(guest.seat,0);
    assert.equal((await call('c','sync',guest.code)).seat,1);
    const first=await call('e','find',null,{colour:0});
    await call('f','find',null,{colour:0},409);
    const last=await call('f','find');
    assert.equal(last.code,first.code);
    assert.equal(last.seat,1);
  }
  console.log('Fixed colours, flexible seats, conflicts, turn ownership and rematches passed in eight duels.');
}
if (process.argv[1]?.endsWith('/phase2b.mjs')) await check();
