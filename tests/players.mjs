// Run with Node 24. Exercise the private API against an isolated pilot DB.
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
const home=await mkdtemp(join(tmpdir(),'playingmonkey-pilot-'));
let server,origin;
async function start(){
  server=spawn(process.execPath,['scripts/local.mjs','--players','--persist'],{
    env:{...process.env,HOME:home,PORT:origin?new URL(origin).port:'0'},stdio:['ignore','pipe','inherit']});
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)});
  origin=String(line).trim().match(/http:\/\/127\.0\.0\.1:\d+$/)[0];
}
async function stop(){
  if(!server||server.exitCode!==null||server.signalCode)return;
  const ended=once(server,'exit');
  server.kill();
  await ended;
}
const cookies={},password='A unique pilot passphrase';
async function post(user,body,status=200,path='players',from=origin){
  const res=await fetch(origin+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',origin:from,cookie:cookies[user]||''},body:JSON.stringify(body)});
  const data=await res.json();
  assert.equal(res.status,status,body.action+' '+(data.error||''));
  assert.doesNotMatch(JSON.stringify(data),/"(salt|verifier|hash|accounts|token|players|password)":/);
  const cookie=res.headers.get('set-cookie');
  if(cookie){
    assert.match(cookie,/HttpOnly.*SameSite=Strict/);
    cookies[user]=cookie.split(';')[0];
  }
  return data;
}
const player=(user,action,more={},status)=>post(user,{action,...more},status);
let code;
const room=(user,action,more={},status)=>post(user,{game:'four-in-a-row',action,token:user.repeat(48),code,...more},status,'rooms');
try{
  await start();
  const register={name:'Tiger',avatar:1,password};
  const guest=await player('guest','view');
  assert.deepEqual(guest,{board:[]});
  await player('guest','inbox',{},401);
  await post('a',{action:'register',...register},403,'players','https://other.example');
  await player('a','register',{...register,password:'short'},400);
  await player('a','register',{...register,name:'<b>Ann</b>'},400);
  assert.equal((await player('a','register',register)).me.listed,0);
  await player('b','register',{...register,name:'TIGER'},409);
  await player('b','register',{...register,name:'Peach'});
  await player('b','profile',{avatar:1,listed:false,requests:false});
  await player('a','request',{name:'Peach'},403);
  assert.equal((await player('b','view')).me.requests,0);
  await player('b','profile',{avatar:1,listed:false,requests:true});
  await player('a','request',{name:'Peach'});
  const inbox=await player('b','inbox');
  assert.deepEqual(Object.keys(inbox).sort(),['friends','invites','name']);
  assert.equal(inbox.name,'Peach');
  assert.equal(inbox.friends[0].incoming,1);
  assert.equal((await player('a','inbox')).friends[0].incoming,0);
  const first=inbox.friends[0].notice;
  assert.match(first,/^[A-F0-9]{32}$/);
  assert.equal((await player('b','inbox')).friends[0].notice,first);
  await player('b','remove',{name:'Tiger'});
  await player('a','request',{name:'Peach'});
  assert.notEqual((await player('b','inbox')).friends[0].notice,first);
  await player('a','accept',{name:'Peach'},403);
  await player('b','accept',{name:'tiger'});
  await player('a','profile',{listed:true,avatar:4});
  await player('b','profile',{listed:true,avatar:3});
  code=(await room('a','create')).code;
  await player('b','invite',{name:'Tiger',code},409);
  await player('a','invite',{name:'Peach',code});
  const invitation=(await player('b','inbox')).invites[0];
  assert.equal(invitation.code,code);
  assert.equal(invitation.game,'four-in-a-row');
  assert.equal(invitation.name,'Tiger');
  assert.match(invitation.notice,/^[a-f0-9]{64}$/);
  await player('a','invite',{name:'Peach',code});
  assert.deepEqual((await player('b','inbox')).invites,[invitation]);
  assert.deepEqual((await player('a','inbox')).invites,[]);
  cookies.c=cookies.a;
  await room('c','join',{},409);
  await room('d','sync',{token:'a'.repeat(48)},409);
  await room('b','join');
  assert.deepEqual((await player('b','view')).invites,[]);
  await room('a','move',{ply:0,move:0,winner:0,accounts:{fake:1}});
  await stop();
  await start();
  assert.equal((await player('a','view')).me.avatar,4);
  assert.equal((await room('a','sync')).moves.length,1);
  for(let ply=1;ply<7;ply++)await room(ply%2?'b':'a','move',{ply,move:ply%2});
  await room('a','move',{ply:6,move:0},409);
  await room('a','rematch');
  await room('b','rematch');
  await room('a','resign',{round:2});
  const winner=await player('a','view',{weekly:true});
  assert.deepEqual(winner.stats,{wins:1,played:1});
  assert.equal(winner.board[0].name,'Tiger');
  assert.equal((await player('b','view')).history[0].outcome,'Loss');
  await player('a','profile',{listed:false,avatar:2});
  assert.deepEqual(await player('guest','view'),{board:[]});
  await player('a','profile',{listed:true,avatar:4});
  // Signing in during a guest round keeps the seat but cannot claim the result.
  code=(await room('d','create',{account:123})).code;
  cookies.d=cookies.a;
  await room('b','join');
  for(let ply=0;ply<7;ply++)await room(ply%2?'b':'d','move',{ply,move:ply%2});
  assert.equal((await player('a','view')).stats.played,1);
  assert.equal((await player('b','view')).stats.played,1);
  const dir=join(home,'.local/state/playingmonkey');
  assert.deepEqual(await readdir(dir),['pilot.sqlite']);
  const db=new DatabaseSync(join(dir,'pilot.sqlite'));
  // Retired games must never create dead room links or erase earned wins.
  db.exec("UPDATE results SET ended=0, game='retired-game'");
  db.prepare(`INSERT INTO invites(sender,recipient,code,game,expires)
    SELECT a.id,b.id,'ABCDEFGHJK','retired-game',? FROM players a,players b
    WHERE a.name='Tiger' AND b.name='Peach'`).run(Date.now()+60000);
  db.close();
  assert.deepEqual((await player('b','inbox')).invites,[]);
  const retired=await player('a','view');
  assert.deepEqual(retired.history,[]);
  assert.deepEqual(retired.stats,{wins:1,played:1});
  assert.equal((await player('b','view',{weekly:true})).board.length,0);
  assert.equal((await player('b','view')).board[0].wins,1);
  await player('b','remove',{name:'Tiger'});
  assert.equal((await player('a','view')).friends.length,0);
  await player('a','logout');
  assert.ok(!(await player('c','view')).me);
  await player('a','login',{name:'Tiger',password:'wrong passphrase'},401);
  await player('a','login',{name:'TIGER',password});
  await player('a','delete',{password:'wrong passphrase'},403);
  await player('a','delete',{password});
  await player('a','login',{name:'Tiger',password},401);
  assert.deepEqual((await player('b','view')).board,[]);
  console.log('Player accounts, private invitations, SQLite restart, verified results, ranking visibility and deletion passed.');
}finally{
  await stop();
  await rm(home,{recursive:true,force:true});
}
