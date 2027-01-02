import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {playerStore} from '../scripts/players.mjs';
import {googleIdentity} from '../ops/production/google.mjs';
import {clientId,publicKey,token} from './google-fixture.mjs';

const origin='https://playingmonkey.in',db=new DatabaseSync(':memory:');
const google=googleIdentity(clientId,publicKey);
let accounts=playerStore(db);
const jars={};
async function call(who,action,data={},expected=200){
  const jar=jars[who]??={};
  const cookie=Object.entries(jar).map(([k,v])=>k+'='+v).join('; ');
  const req=new Request(origin+'/api/players',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},
    body:JSON.stringify({action,...data})});
  const res=await accounts.api(req);
  const result=await res.json();
  assert.equal(res.status,expected,action+' '+(result.error||''));
  assert.doesNotMatch(JSON.stringify(result),/private@example|Private Name|google-user-one|verifier|credential|subject/);
  for(const line of res.headers.getSetCookie()){
    assert.match(line,/; HttpOnly; Secure; Path=\/; SameSite=Strict;/);
    const [name,value]=line.split(';')[0].split('=');
    jar[name]=value;
  }
  return result;
}
async function begin(who,purpose='login',password){
  const r=await call(who,'googleStart',{purpose,password});
  assert.equal(r.clientId,clientId);
  assert.ok(r.nonce);
  return r.nonce;
}
const password='A disposable private passphrase';
try{
  await call('a','googleStart',{purpose:'login'},503);
  await call('a','register',{name:'Tiger',avatar:3,password});
  await call('b','register',{name:'Peach',avatar:4,password});
  await call('a','request',{name:'Peach'});
  await call('b','accept',{name:'Tiger'});
  db.exec("INSERT INTO results VALUES ('example',1,'chess','Win',1000)");
  accounts=playerStore(db,google);
  for(const changes of [{iss:'https://other.invalid'},{aud:'wrong'},{azp:'wrong'},{nonce:'wrong'},{exp:123},{iat:1},{sub:''}]){
    const nonce=await begin('c');
    await call('c','googleFinish',{purpose:'login',credential:token(nonce,changes)},403);
  }
  const credential=token(await begin('c'));
  await call('d','googleFinish',{purpose:'login',credential},409);
  await call('c','googleFinish',{purpose:'login',credential:credential.slice(0,-20)+'AAAA'},403);
  await call('c','googleFinish',{purpose:'login',credential},409);
  await call('a','googleStart',{purpose:'link',password:'incorrect password'},403);
  const link=token(await begin('a','link',password));
  await call('a','googleFinish',{purpose:'link',credential:link});
  await call('a','logout');
  await call('b','googleFinish',{purpose:'link',credential:token(await begin('b','link',password))},409);
  const view=await call('c','googleFinish',{purpose:'login',credential:token(await begin('c'))});
  assert.equal(view.me.name,'Tiger');
  assert.equal(view.me.googleLinked,true);
  assert.equal(view.me.googleOnly,false);
  assert.equal(view.stats.wins,1);
  assert.equal(view.friends[0].name,'Peach');
  await call('a','login',{name:'Tiger',password});
  await call('a','googleUnlink',{password:'incorrect password'},403);
  await call('a','googleUnlink',{password});
  await call('c','inbox',{},401);
  const signup=await call('c','googleFinish',{purpose:'login',credential:token(await begin('c'))});
  assert.equal(signup.next,'googleRegister');
  const fields={ticket:signup.ticket,name:'Tiger',avatar:0};
  await call('d','googleRegister',fields,409);
  await call('c','googleRegister',fields,409);
  fields.name='Otter';
  await call('d','googleRegister',fields,409);
  const fresh=await call('c','googleRegister',fields);
  assert.equal(fresh.me.googleOnly,true);
  assert.equal(fresh.me.listed,0);
  await call('c','googleUnlink',{password},403);
  await call('c','delete',{password},403);
  await call('c','logout');
  await call('c','googleRegister',{...fields,name:'Another'},409);
  await call('c','login',{name:'Otter',password},401);
  assert.equal((await call('c','googleFinish',{purpose:'login',credential:token(await begin('c'))})).me.name,'Otter');
  await call('c','googleFinish',{purpose:'delete',credential:token(await begin('c','delete'),{sub:'other-account'})},403);
  const confirmation=await call('c','googleFinish',{purpose:'delete',credential:token(await begin('c','delete'))});
  assert.equal(confirmation.next,'googleDelete');
  await call('c','googleDelete',{ticket:confirmation.ticket});
  assert.equal(db.prepare('SELECT count(*) AS n FROM google_links').get().n,0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM players').get().n,2);
  console.log('Google sign-in, claim checks, browser binding, replay prevention, linking, unlinking and deletion passed.');
}finally{db.close();}
