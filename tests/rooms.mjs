import assert from 'node:assert/strict';
import {memoryStore} from '../scripts/memory-store.mjs';
import {expire,lifetime,latest} from '../server/snapshots.mjs';
import {handleRoom} from '../server/rooms.mjs';

const store=memoryStore();
const host='a'.repeat(48),guest='b'.repeat(48),other='c'.repeat(48);
let code, game='four-in-a-row';
async function call(token,action,extra={},expect=200) {
  const req=new Request('https://pixelrush.example/api/rooms',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({token,action,code,game,...extra})});
  const response=await handleRoom(req,()=>store);
  const result=await response.json();
  if (expect) assert.equal(response.status,expect,action+' '+JSON.stringify(result));
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.ok(!('players' in result) && !('token' in result));
  return {...result,status:response.status};
}
{
  code=(await call(host,'create')).code;
  await call(host,'move',{move:1,ply:0},409);
  await call(guest,'sync',{},403);
  await call(guest,'join',{game:'chess'},404);
  const joins=await Promise.all([guest,other].map(t=>call(t,'join',{},null)));
  assert.deepEqual(joins.map(r=>r.status).sort(),[200,409]);
  const second=joins[0].seat===1?guest:other;
  assert.equal((await call(second,'join')).seat,1);
  await call(second,'move',{move:1,ply:0},409);
  await call(host,'move',{move:7,ply:0},422);
  const race=await Promise.all([0,0].map(move=>call(host,'move',{move,ply:0},null)));
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  await call(host,'chat',{index:'hello'},400);
  const [,chat]=await Promise.all([call(second,'move',{move:1,ply:1}),call(host,'chat',{index:0})]);
  assert.equal(chat.messages[0].text,'Good luck!');
  await call(host,'chat',{index:1},429);
  assert.deepEqual((await call(host,'sync')).moves,[0,1]);
  for(let ply=2;ply<7;ply++)await call(ply%2?second:host,'move',{move:ply%2,ply});
  assert.equal((await call(host,'sync')).done,true);
  await call(second,'move',{move:2,ply:7},409);
  game='chess';
  code=(await call(host,'create')).code;
  await call(guest,'join');
  await call(host,'move',{move:'e2e5',ply:0},422);
  await call(host,'move',{move:'e2e4q',ply:0},422);
  for (const [ply,move] of ['f2f3','e7e5','g2g4','d8h4'].entries())
    await call(ply%2?guest:host,'move',{ply,move});
  assert.equal((await call(guest,'sync')).done,true);
  await call(host,'leave');
  assert.equal((await call(guest,'sync')).closed,true);
  const end=await latest(store,code,0);
  assert.ok(end.room.closed);
  assert.deepEqual((await latest(store,code,9999)),end);
  assert.deepEqual((await latest(store,code,end.revision)),end);
  assert.equal(end.revision,6);
  assert.equal((await store.get(code+'/0')).players.length,1);
  assert.equal((await store.get(code+'/1')).moves.length,0);
  const clock=Date.now;
  try {
    Date.now=()=>clock()+lifetime+1000;
    await call(guest,'sync',{},404);
    const fresh=await call(host,'create');
    await expire(store);
    assert.equal((await latest(store,code)),null);
    assert.equal((await store.list()).blobs.length,1);
    assert.equal((await call(host,'sync',{code:fresh.code})).revision,0);
  } finally { Date.now=clock; }
  console.log('Room permissions, races, chat limits, legal moves, both finishes, immutable history, expiry and cleanup passed.');
}
