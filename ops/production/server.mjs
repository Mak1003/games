// The named Cloudflare tunnel is the only intended proxy. Never bind a LAN address.
import {createServer} from 'node:http';
import {isIP} from 'node:net';
import {readdirSync,readFileSync} from 'node:fs';
import {extname} from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {driveSaves} from './drive.mjs';
import {configuredGoogle} from './google.mjs';
import {sqliteStore} from '../../scripts/sqlite-store.mjs';
import {handleRoom} from '../../server/rooms.mjs';
import {expire} from '../../server/snapshots.mjs';

process.umask(0o077);
const host='playingmonkey.in', origin='https://'+host;
const types=new Map(Object.entries({
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.json':'application/json','.xml':'application/xml',
  '.txt':'text/plain; charset=utf-8','.wasm':'application/wasm','.woff2':'font/woff2',
  '.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.mp3':'audio/mpeg'
}));
// Build a fixed asset map. No request path is ever passed to the filesystem.
const assets=new Map();
function representation(body) {
  return {body,etag:'"'+createHash('sha256').update(body).digest('base64url')+'"'};
}
// Cloudflare can request gzip from the tunnel. Compress public files once at
// startup. Each encoding gets its own validator and byte count.
function acceptsGzip(header='') {
  return header.split(',').some(item=>{
    const match=/^\s*gzip\s*(?:;\s*q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?\s*$/i.exec(item);
    return match && (match[1]===undefined || Number(match[1])>0);
  });
}
function collect(dir) {
  for (const entry of readdirSync('site'+dir,{withFileTypes:true})) {
    const path=dir+entry.name;
    if (entry.name.startsWith('.')) continue;
    if (entry.isDirectory()) { collect(path+'/'); continue; }
    const type=types.get(extname(path));
    if (!entry.isFile() || !type) continue;
    const body=readFileSync('site'+path);
    const asset={type,...representation(body)};
    if (body.length>=1024 && /\.(html|js|css|svg|json|wasm|txt|xml)$/.test(path)) {
      const gzip=gzipSync(body,{level:4});
      if (gzip.length<body.length) asset.gzip=representation(gzip);
    }
    assets.set(path.replace(/\/index\.html$/,'/'),asset);
  }
}
collect('/');
if (!assets.get('/robots.txt')?.body.includes('Sitemap: '+origin+'/sitemap.xml') ||
    !assets.get('/')?.body.includes('rel="canonical" href="'+origin+'/"') || !assets.has('/404.html') ||
    !assets.get('/')?.body.includes('src="/players.js?v=') ||
    !['/players.js','/progress.js','/cloud.js','/notices.js','/players.css','/assets/monkey-call.mp3'].every(path=>assets.has(path)))
  throw Error('Build the playingmonkey.in release before starting the origin.');
const google=configuredGoogle();
const store=sqliteStore({production:true,players:true,google,drive:driveSaves(google.clientId)});
async function clean(){
  store.accounts.cleanup();
  await expire(store);
}
await clean();
const cleanup=setInterval(()=>clean().catch(()=>console.error('Database cleanup failed.')),3600000);

// Bound requests per address and keep expensive authentication separate from gameplay.
// The edge overwrites CF-Connecting-IP. Missing/invalid values share one bucket.
const clients=new Map();
const limits={requests:300,creates:20,auth:10,google:24,cloud:30,registrations:4,social:15};
function allow(ip,kind='requests') {
  const key=isIP(ip)?ip:'local', now=Date.now();
  let bucket=clients.get(key);
  if (!bucket || now-bucket.start>=60000) {
    if (!bucket && clients.size>=20000) return false;
    bucket={start:now};
    clients.set(key,bucket);
  }
  bucket[kind]=(bucket[kind]||0)+1;
  return bucket[kind]<=limits[kind];
}
const sweep=setInterval(()=>{
  for (const [key,bucket] of clients) if (Date.now()-bucket.start>=60000) clients.delete(key);
},60000);

async function serve(req,res) {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options','SAMEORIGIN');
  res.setHeader('Content-Security-Policy',"frame-ancestors 'self'; object-src 'none'; base-uri 'self'");
  res.setHeader('Strict-Transport-Security','max-age=86400');
  res.setHeader('Cache-Control','private, no-store');
  const error=(status,message)=>res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify({error:message}));
  const path=req.url.split('?')[0];
  if (!/^\/(?!\/)/.test(path) || path.includes('\\')) return error(400,'Invalid URL.');
  const read=req.method==='GET'||req.method==='HEAD';
  if (req.headers.host==='www.'+host && read) return res.writeHead(308,{Location:origin+req.url}).end();
  if (req.headers.host!==host) return error(421,'Unknown host.');
  if (path==='/healthz') {
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    if (!read) return error(405,'Use GET or HEAD.');
    // Read through the same SQLite connection as a room sync. Never create a room,
    // return a snapshot, expose metrics or report healthy on a database failure.
    let ok=false;
    try {
      await store.get('health/readiness');
      ok=assets.has('/games/') && assets.has('/app.js');
    } catch { /* Return only a generic failure to the public monitor. */ }
    return res.writeHead(ok?200:503,{'Content-Type':'text/plain; charset=utf-8'})
      .end(req.method==='HEAD'?undefined:ok?'playingmonkey-ok\n':'unavailable\n');
  }
  const players=path==='/api/players';
  if (players || path==='/api/rooms') {
    if (req.method!=='POST') return error(405,'Use POST.');
    if (req.headers.origin!==origin) return error(403,'Open PlayingMonkey to play.');
    if (req.headers['content-type']?.split(';')[0]!=='application/json') return error(415,'Use JSON.');
    const ip=req.headers['cf-connecting-ip'];
    if (!allow(ip)) return error(429,'Please wait a minute.');
    const limit=players?8192:1024;
    if (+req.headers['content-length']>limit) return error(413,'Message too large.');
    const chunks=[];
    let size=0;
    for await (const chunk of req.iterator({destroyOnReturn:false})) {
      if ((size+=chunk.length)>limit) {
        res.setHeader('Connection','close');
        return error(413,'Message too large.');
      }
      chunks.push(chunk);
    }
    const body=Buffer.concat(chunks);
    let data;
    try { data=JSON.parse(body.toString()); }
    catch { return size>2048 ? error(413,'Message too large.') : error(400,'Invalid message.'); }
    if (players) {
      if (size>2048 && !['googleFinish','cloudConnect','cloudSync'].includes(data?.action)) return error(413,'Message too large.');
      if (['googleStart','googleFinish','googleDelete'].includes(data?.action) && !allow(ip,'google'))
        return error(429,'Too many Google attempts. Please wait a minute.');
      if (['cloudConnect','cloudSync','cloudErase'].includes(data?.action) && !allow(ip,'cloud'))
        return error(429,'Too many sync requests. Try again in a minute.');
      const passwordCheck=['register','login','delete','googleUnlink'].includes(data?.action) ||
        (data?.action==='googleStart' && data.purpose==='link');
      if (passwordCheck && !allow(ip,'auth'))
        return error(429,'Too many attempts. Please wait a minute.');
      if (['register','googleRegister'].includes(data?.action) && !allow(ip,'registrations'))
        return error(429,'Too many registrations. Please wait a minute.');
      if (['request','invite'].includes(data?.action) && !allow(ip,'social'))
        return error(429,'Too many requests. Please wait a minute.');
    } else if (['create','find'].includes(data?.action) && !allow(ip,'creates'))
      return error(429,'Too many new rooms. Please wait a minute.');
    const request=new Request(origin+path,{method:'POST',headers:{
      origin,'content-type':'application/json',cookie:req.headers.cookie||''
    },body});
    const result=players ? await store.accounts.api(request)
      : await handleRoom(request,()=>store,store.accounts.identify(request)?.id);
    const cookie=result.headers.get('set-cookie');
    if (players && cookie) res.setHeader('Set-Cookie',cookie);
    return res.writeHead(result.status,{'Content-Type':'application/json'}).end(await result.text());
  }
  if (!read) return error(405,'Use GET or HEAD.');
  const canonical=path.replace(/\/index\.html$/,'/');
  const target=canonical===path ? path+'/' : canonical;
  if (assets.has(target)) return res.writeHead(308,{Location:origin+target+req.url.slice(path.length)}).end();
  const found=assets.get(path);
  const asset=found||assets.get('/404.html');
  const {type}=asset;
  const gzip=found?.gzip && acceptsGzip(req.headers['accept-encoding']);
  const {body,etag}=gzip?asset.gzip:asset;
  if (found?.gzip) res.setHeader('Vary','Accept-Encoding');
  if (gzip) res.setHeader('Content-Encoding','gzip');
  if (found) {
    res.setHeader('ETag',etag);
    res.setHeader('Cache-Control','public, max-age=0, must-revalidate');
    if (req.headers['if-none-match']===etag) return res.writeHead(304).end();
  }
  res.writeHead(found?200:404,{'Content-Type':type,'Content-Length':body.length});
  res.end(req.method==='HEAD'?undefined:body);
}
const server=createServer({headersTimeout:10000,requestTimeout:15000,maxHeaderSize:16384},(req,res)=>{
  serve(req,res).catch(()=>{
    if (!res.headersSent) res.writeHead(503);
    res.end();
  });
});
server.maxConnections=512;
server.maxRequestsPerSocket=500;
server.listen(process.env.PORT==='0'?0:8181,'127.0.0.1',()=>{
  console.log('PlayingMonkey origin on 127.0.0.1:'+server.address().port);
});
function stop(){
  clearInterval(sweep);
  clearInterval(cleanup);
  server.close(()=>store.close());
}
process.once('SIGTERM',stop);
process.once('SIGINT',stop);
