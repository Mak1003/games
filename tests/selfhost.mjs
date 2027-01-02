// Run the release itself using only disposable files and ephemeral loopback ports.
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {assess,backupReadable,newestBackup} from '../ops/production/monitor.mjs';
import {execFileSync,spawn} from 'node:child_process';
import {once} from 'node:events';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chmodSync,writeFileSync,cpSync,existsSync,mkdtempSync,readdirSync,renameSync,rmSync,statSync} from 'node:fs';
import {request} from 'node:http';
import {DatabaseSync} from 'node:sqlite';

const home=mkdtempSync(join(tmpdir(),'pm-selfhost-'));
const env={HOME:home,PATH:process.env.PATH,PORT:'0',NODE_OPTIONS:'--disable-warning=MODULE_TYPELESS_PACKAGE_JSON'};
const state=join(home,'.local/state/playingmonkey-prod');
const file=join(state,'rooms.sqlite');
const host='playingmonkey.in', origin='https://'+host;
let server,port,code;
async function start(){
  server=spawn(process.execPath,['ops/production/server.mjs'],{cwd:home,env,stdio:['ignore','pipe','inherit']});
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)});
  port=Number(String(line).match(/127\.0\.0\.1:(\d+)/)?.[1]);
  assert.ok(port);
}
async function stop(){
  if (!server || server.exitCode!==null || server.signalCode) return;
  const done=once(server,'exit');
  server.kill();
  await done;
}
function call(path,status=200,headers={},body,method=body===undefined?'GET':'POST'){
  return new Promise((resolve,reject)=>{
    const req=request({hostname:'127.0.0.1',port,path,method,headers:{host,...headers}},res=>{
      const chunks=[];
      res.on('data',data=>chunks.push(data));
      res.on('error',reject);
      res.on('end',()=>{
        if (status!==res.statusCode) return reject(Error(path+' expected '+status+', got '+res.statusCode));
        resolve({headers:res.headers,body:Buffer.concat(chunks)});
      });
    });
    req.on('error',reject);
    req.setTimeout(10000,()=>req.destroy(Error('Timeout')));
    if (Array.isArray(body)) {for (const part of body) req.write(part);req.end();}
    else req.end(body);
  });
}
const json={origin,'content-type':'application/json'};
async function play(seat,action,extra={},status=200,ip='192.0.2.1'){
  const res=await call('/api/rooms',status,{...json,'cf-connecting-ip':ip},JSON.stringify({
    game:'chess',token:seat.repeat(48),code,action,...extra
  }));
  assert.match(res.headers['cache-control'],/no-store/);
  return JSON.parse(res.body);
}
try {
  for (const path of ['site','scripts','server','ops','build.js','package.json'])
    cpSync(path,join(home,path),{recursive:true});
  execFileSync('bash',['ops/production/build.sh'],{cwd:home,env:{...env,NETLIFY:'true',ADSENSE_CLIENT:'invalid',GA4_ID:'G-UNEXPECTED'}});
  await start();
  const root=await call('/');
  assert.equal(root.headers['x-content-type-options'],'nosniff');
  assert.match(root.headers['content-security-policy'],/frame-ancestors 'self'/);
  assert.equal(root.headers['strict-transport-security'],'max-age=86400');
  const health=await call('/healthz');
  assert.equal(String(health.body),'playingmonkey-ok\n');
  assert.match(health.headers['cache-control'],/no-store/);
  assert.match(health.headers['x-robots-tag'],/noindex/);
  assert.equal((await call('/healthz',200,{},undefined,'HEAD')).body.length,0);
  await call('/healthz',405,{},'{}');
  await call('/healthz',421,{host:'other.example'});
  assert.equal((await call('/',200,{},undefined,'HEAD')).body.length,0);
  await call('/',304,{'if-none-match':root.headers.etag});
  await call('/',421,{host:'other.example'});
  assert.equal((await call('/games/?a=b',308,{host:'www.'+host})).headers.location,origin+'/games/?a=b');
  assert.equal((await call('/games/chess',308)).headers.location,origin+'/games/chess/');
  assert.match(String((await call('/privacy/')).body),/Cloudflare/);
  assert.match(String((await call('/contact/')).body),/mak.services2002@gmail.com/);
  const routes=Array.from(String((await call('/sitemap.xml')).body).matchAll(/<loc>([^<]+)<\/loc>/g),m=>new URL(m[1]));
  assert.equal(routes.length,120);
  for (const url of routes) {
    assert.equal(url.origin,origin);
    const html=String((await call(url.pathname)).body);
    assert.ok(html.includes('rel="canonical" href="'+url.href+'"'),url.pathname);
    assert.doesNotMatch(html,/noindex|googlesyndication|google-adsense-account|src="\/players\.js|googletagmanager\.com/);
    const ids=Array.from(html.matchAll(/src="\/analytics\.js" data-id="([^"]+)"/g),m=>m[1]);
    assert.deepEqual(ids,['G-ZKR4T4NXBG'],url.pathname);
    assert.equal(html.includes('id="analyticsPrompt"'),url.pathname!=='/privacy/',url.pathname);
    const image=html.match(/property="og:image" content="([^"]+)"/)?.[1];
    assert.equal((await call(new URL(image).pathname)).headers['content-type'],'image/jpeg');
  }
  assert.match((await call('/analytics.js')).headers['content-type'],/javascript/);
  assert.doesNotMatch(String((await call('/missing/',404)).body),/analytics\.js|analyticsPrompt/);
  const wasm=await call('/vendor/sgt/net.wasm');
  assert.equal(wasm.headers['content-type'],'application/wasm');
  assert.ok(WebAssembly.validate(wasm.body));
  for (const [path,raw] of [['/',root],['/vendor/sgt/net.wasm',wasm],['/minis/play.js',await call('/minis/play.js')]]) {
    const headers={'accept-encoding':'br, gzip;q=0.8'};
    const packed=await call(path,200,{...headers,'if-none-match':raw.headers.etag});
    assert.equal(packed.headers.vary,'Accept-Encoding');
    assert.equal(packed.headers['content-encoding'],'gzip');
    assert.ok(packed.body.length<raw.body.length);
    assert.deepEqual(gunzipSync(packed.body),raw.body);
    await call(path,304,{...headers,'if-none-match':packed.headers.etag});
    assert.equal((await call(path,200,headers,undefined,'HEAD')).headers['content-length'],String(packed.body.length));
    assert.deepEqual((await call(path,200,{'accept-encoding':'gzip;q=0, br'})).body,raw.body);
    console.log(path,raw.body.length,'bytes to',packed.body.length,'with gzip.');
  }
  for (const path of ['/players.js','/api/players','/.env','/../package.json','/rooms.sqlite','/_headers','/ads.txt','/missing/'])
    assert.match(String((await call(path,404)).body),/Page not found/);
  await call('/api/rooms',405);
  await call('/api/rooms',403,{},'{}');
  await call('/api/rooms',403,{...json,origin:'https://elsewhere.example'},'{}');
  await call('/api/rooms',415,{origin},'{}');
  await call('/api/rooms',413,json,'a'.repeat(1025));
  await call('/api/rooms',413,json,['a'.repeat(1024),'a']);
  await call('/api/rooms',400,json,'{');
  code=(await play('a','create')).code;
  await play('b','join');
  await play('a','move',{move:'e2e4',ply:0});
  execFileSync(process.execPath,['ops/virtualbox/backup.mjs','--production'],{cwd:home,env});
  await play('b','move',{move:'e7e5',ply:1});
  await stop();
  await start();
  assert.deepEqual((await play('a','sync')).moves,['e2e4','e7e5']);
  await stop();
  const backups=state+'-backups';
  const stamp=newestBackup(backups);
  const backup=join(backups,readdirSync(backups)[0]);
  assert.ok(backupReadable(backups,stamp));
  assert.equal(backupReadable(backups,stamp+1),false);
  const sample={load:1,cores:4,memFree:4e9,memTotal:8e9,diskFree:50e9,diskTotal:100e9,backupAge:Date.now()-stamp};
  assert.deepEqual(assess(sample),[]);
  for(const danger of [{load:4},{diskFree:1e9},{memFree:1e8},{backupAge:51*60000},{backupAge:Infinity},{backupAge:-1}])
    assert.equal(assess({...sample,...danger}).length,1);
  assert.equal(statSync(backup).mode&0o777,0o600);
  assert.equal(existsSync(join(home,'.local/state/playingmonkey')),false);
  renameSync(file,file+'.test');
  cpSync(backup,file);
  const db=new DatabaseSync(file);
  db.prepare('INSERT INTO snapshots VALUES (?,?)').run('ABCDEFGH23/0','{"expires":1}');
  db.close();
  await start();
  assert.deepEqual((await play('b','sync')).moves,['e2e4']);
  const check=new DatabaseSync(file,{readOnly:true});
  assert.equal(check.prepare("SELECT key FROM snapshots WHERE key='ABCDEFGH23/0'").get(),undefined);
  check.close();
  for (let i=0;i<21;i++) await play('c','create',{},i===20?429:200,'192.0.2.2');
  const times=[];
  await Promise.all(Array.from({length:8},async()=>{
    for(let i=0;i<40;i++) {
      const start=performance.now();
      if(i%2) await call('/games/chess/');
      else assert.deepEqual((await play('b','sync')).moves,['e2e4']);
      times.push(performance.now()-start);
    }
  }));
  // Only the temporary backup is touched. The restored database must stay online.
  chmodSync(backup,0o644);
  assert.equal(backupReadable(backups,stamp),false);
  chmodSync(backup,0o600);
  writeFileSync(backup,'damaged backup');
  assert.equal(backupReadable(backups,stamp),false);
  const isolated=new DatabaseSync(file);
  isolated.exec('ALTER TABLE snapshots RENAME TO offline');
  assert.equal(String((await call('/healthz',503)).body),'unavailable\n');
  await call('/');
  isolated.exec('ALTER TABLE offline RENAME TO snapshots');
  isolated.close();
  await call('/healthz');
  times.sort((a,b)=>a-b);
  console.log('120 pages, opt-in GA4 configuration, sharing images, access controls, room limits, restart, expiry and restored moves passed.');
  console.log('Health endpoint, local backup checks and resource warnings passed.');
  console.log('Local sample: 320 requests, 8 workers, half room syncs. p95 '+times[303].toFixed(1)+' ms.');
} finally {
  await stop();
  rmSync(home,{recursive:true,force:true});
}
