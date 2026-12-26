// Local-only server. No credentials or hosted database access.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {memoryStore} from './memory-store.mjs';
import {expire} from '../server/snapshots.mjs';
import {handleRoom} from '../server/rooms.mjs';

const persistent = process.argv.includes('--persist');
const players=process.argv.includes('--players');
const store = persistent || players ? (await import('./sqlite-store.mjs')).sqliteStore({players,temporary:!persistent}) : memoryStore();
if(players){
  store.accounts.cleanup();
  setInterval(()=>store.accounts.cleanup(),3600000).unref();
}
// Clear expired matches on boot, including time spent with the VM powered off.
if (persistent) await expire(store);
setInterval(()=>expire(store).catch(err=>console.error('Room cleanup failed',err.code)),3600000).unref();
const types={'.mp3':'audio/mpeg','.html':'text/html','.js':'application/javascript','.css':'text/css','.wasm':'application/wasm',
  '.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.json':'application/json',
  '.xml':'application/xml','.txt':'text/plain','.png':'image/png'};
const site=resolve('site');
const port=Number(process.env.PORT||3000);
const server=createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://'+req.headers.host);
    if(players && (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host) || url.host!==req.headers.host)){
      res.writeHead(403).end();
      return;
    }
    const playerAPI=players && url.pathname==='/api/players';
    if(playerAPI || url.pathname==='/api/rooms'){
      const request=new Request(url,{method:req.method,headers:req.headers,
        ...(req.method==='POST'?{body:req,duplex:'half'}:{})});
      const result=playerAPI ? await store.accounts.api(request)
        : await handleRoom(request,()=>store,store.accounts?.identify(request)?.id);
      res.writeHead(result.status,Object.fromEntries(result.headers));
      res.end(await result.text());
      return;
    }
    const file=resolve(site,'.'+decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':''));
    if(!file.startsWith(site+'/'))throw Error();
    const data=await readFile(file);
    res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');
    if(players && extname(file)==='.html'){
      res.setHeader('Cache-Control','no-store');
      const tag='<script defer src="/app.js"></script>';
      res.end(data.toString().replace(tag,tag+'<link rel="stylesheet" href="/players.css"><script defer src="/notices.js"></script><script defer src="/players.js"></script>'));
    }else res.end(data);
  } catch {
    res.writeHead(404,{'Content-Type':'text/html'});
    res.end(await readFile('site/404.html'));
  }
});
server.on('error',error=>{
  if(error.code!=='EADDRINUSE')throw error;
  console.error('Port '+port+' is already in use on 127.0.0.1. Server did not start.');
  process.exitCode=1;
});
server.listen(port,'127.0.0.1',()=>{
  console.log('PlayingMonkey ready at http://127.0.0.1:'+server.address().port);
  if(players && persistent && port===3001)
    console.log('Open http://127.0.0.1:3033/ through your SSH tunnel. Press Ctrl+C to stop.');
});
