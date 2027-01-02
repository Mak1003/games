import assert from 'node:assert/strict';
import {gunzipSync,gzipSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {driveSaves} from '../ops/production/drive.mjs';
import {googleIdentity} from '../ops/production/google.mjs';
import {playerStore} from '../scripts/players.mjs';
import {clientId,publicKey,token} from './google-fixture.mjs';
import catalog from '../site/catalog.js';
import progressRules from '../site/progress.js';

const {merge,favoritesOf}=progressRules(catalog.allGames);
const db=new DatabaseSync(':memory:');
let file,writes=0,wait,release,denial;
const secret='disposable-test-access-key';
const drive=driveSaves(clientId,async(url,{method,headers,body,redirect})=>{
  assert.equal(redirect,'error');
  assert.ok(!url.includes(secret));
  if(url==='https://openidconnect.googleapis.com/v1/userinfo')
    return Response.json({sub:headers.Authorization==='Bearer '+secret?'google-user-one':'other-account'});
  assert.equal(headers.Authorization,'Bearer '+secret);
  const u=new URL(url);
  assert.equal(u.origin,'https://www.googleapis.com');
  if(method==='GET'&&u.searchParams.has('spaces')){
    if(denial)return Response.json({error:{message:'DO_NOT_COPY',...denial}},{status:403});
    if(wait){wait();await new Promise(r=>release=r);}
    assert.equal(u.searchParams.get('spaces'),'appDataFolder');
    return Response.json({files:file?[{id:'file_one'}]:[]});
  }
  if(method==='POST'){
    assert.equal(u.searchParams.get('uploadType'),'multipart');
    const marker=headers['Content-Type'].split('boundary=')[1];
    const text=body.toString('latin1').split('--'+marker);
    assert.equal(text.length,4);
    assert.deepEqual(JSON.parse(text[1].split('\r\n\r\n')[1]).parents,['appDataFolder']);
    file=Buffer.from(text[2].slice(text[2].indexOf('\r\n\r\n')+4,-2),'latin1');
    writes++;
    return Response.json({id:'file_one'});
  }
  assert.ok(u.pathname.endsWith('/file_one'));
  if(method==='DELETE'){file=null;return new Response(null,{status:204});}
  if(method==='PATCH'){file=body;writes++;return Response.json({id:'file_one'});}
  assert.equal(u.searchParams.get('alt'),'media');
  return new Response(file);
});
const accounts=playerStore(db,googleIdentity(clientId,publicKey),drive);
const jars={a:{},b:{}};
async function post(who,action,data={},status=200){
  const origin='https://playingmonkey.in',jar=jars[who];
  const cookie=Object.entries(jar).map(([k,v])=>k+'='+v).join('; ');
  const res=await accounts.api(new Request(origin+'/api/players',{method:'POST',
    headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({action,...data})}));
  for(const line of res.headers.getSetCookie()){
    const [key,value]=line.split(';')[0].split('=');
    jar[key]=value;
  }
  const value=await res.json();
  assert.equal(res.status,status,action+' '+(value.error||''));
  assert.doesNotMatch(JSON.stringify(value),/disposable-test|google-user-one|private@example|DO_NOT_COPY/);
  return value;
}
async function login(who){
  const {nonce}=await post(who,'googleStart',{purpose:'login'});
  let view=await post(who,'googleFinish',{purpose:'login',credential:token(nonce)});
  if(view.ticket)view=await post(who,'googleRegister',{ticket:view.ticket,name:'Solo',avatar:1});
  return view.me.cloud;
}
const snapshot=()=>JSON.parse(gunzipSync(file));
try{
  await post('a','cloudSync',{},403);
  const a=await login('a'),b=await login('b');
  assert.equal(a.slot,b.slot);
  assert.ok(!a.grant);
  const auth={slot:a.slot,access:secret,expires:3600};
  await post('a','cloudConnect',{...auth,access:'wrong-account'},403);
  assert.equal(writes,0);
  const initial=await post('a','cloudConnect',auth);
  denial={details:[{reason:'ACCESS_TOKEN_SCOPE_INSUFFICIENT'}]};
  assert.match((await post('a','cloudSync',{...initial,progress:merge()},403)).error,/allow/);
  assert.equal((await post('a','session')).me.cloud.grant,undefined);
  const one=await post('a','cloudConnect',auth);
  assert.ok(one.until-one.serverTime>3500000);
  for(const [issue,code,expected] of [
    [{details:[{reason:'SERVICE_DISABLED'}]},424,/API is disabled/],
    [{errors:[{reason:'accessNotConfigured'}]},424,/API is disabled/],
    [{errors:[{reason:'storageQuotaExceeded'}]},424,/Drive is full/],
    [{errors:[{reason:'domainPolicy'}]},424,/organization/],
    [{errors:[{reason:'userRateLimitExceeded'}]},429,/limited requests/],
    [{},424,/file list request/]
  ]){
    denial=issue;
    assert.match((await post('a','cloudSync',{...one,progress:merge()},code)).error,expected);
    assert.equal((await post('a','session')).me.cloud.grant,one.grant);
    assert.equal(writes,0);
  }
  denial=null;
  const two=await post('b','cloudConnect',auth);
  assert.notEqual(one.grant,two.grant);
  assert.equal((await post('a','session')).me.cloud.grant,one.grant);
  await post('b','cloudSync',{...one,progress:merge()},401);
  const left=merge({hearts:{1:10,2:25},best:{1:123,climb:10},levels:{1:{cleared:3,bests:[20,70]}},runDay:1,runBest:880});
  await post('a','cloudSync',{...one,progress:{...left,rooms:'DO_NOT_COPY',password:'DO_NOT_COPY'}});
  assert.deepEqual(snapshot(),left);
  const right=merge({hearts:{1:-20,3:30},best:{1:55,climb:60},levels:{1:{cleared:1,bests:[30]}},runDay:2,runBest:100});
  const combined=merge(left,right);
  assert.deepEqual(combined,merge(right,left));
  assert.equal(combined.runBest,100);
  assert.deepEqual(combined.levels[1].bests,[30,70]);
  assert.deepEqual(favoritesOf(combined),[3,2]);
  const {progress}=await post('b','cloudSync',{...two,progress:right});
  assert.deepEqual(progress,combined);
  assert.deepEqual(snapshot(),combined);
  assert.deepEqual((await post('a','cloudSync',{...one,progress:left})).progress,combined);
  assert.equal(writes,2);
  const locked=new Promise(r=>wait=r);
  const reading=post('a','cloudSync',{...one,progress:left});
  await locked;
  await post('b','cloudSync',{...two,progress:right},429);
  wait=null;release();await reading;
  for(const broken of [Buffer.from('broken'),gzipSync('x'.repeat(18000)),gzipSync('{"version":4}'),
    gzipSync(JSON.stringify({...combined,unknown:true}))]){
    file=broken;
    await post('a','cloudSync',{...one,progress:left},409);
    assert.deepEqual(file,broken);
  }
  file=gzipSync(JSON.stringify(combined));
  await post('a','cloudPause',one);
  await post('a','cloudSync',{...one,progress:left},401);
  await post('b','cloudErase',two,400);
  await post('b','cloudErase',{...two,confirm:true});
  assert.equal(file,null);
  await post('b','cloudSync',{...two,progress:right},401);
  await post('a','cloudConnect',auth);
  await post('a','logout');
  assert.equal((await login('a')).grant,undefined);
  console.log('Drive consent, account binding, gzip, two-device merge, concurrency, safe recovery, pause and deletion passed.');
}finally{db.close();}
