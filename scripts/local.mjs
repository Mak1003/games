// Local-only server. No credentials or hosted database access.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {memoryStore} from './memory-store.mjs';
import {expire} from '../server/snapshots.mjs';
import {handleRoom} from '../server/rooms.mjs';

const persistent = process.argv.includes('--persist');
const store = persistent ? (await import('./sqlite-store.mjs')).sqliteStore() : memoryStore();
// Clear expired matches on boot, including time spent with the VM powered off.
if (persistent) await expire(store);
setInterval(()=>expire(store).catch(err=>console.error('Room cleanup failed',err.code)),3600000).unref();
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.wasm':'application/wasm',
  '.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.json':'application/json',
  '.xml':'application/xml','.txt':'text/plain','.png':'image/png'};
const site=resolve('site');
const port=Number(process.env.PORT||3000);
const server=createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://'+req.headers.host);
    if(url.pathname==='/api/rooms'){
      const request=new Request(url,{method:req.method,headers:req.headers,
        ...(req.method==='POST'?{body:req,duplex:'half'}:{})});
      const result=await handleRoom(request,()=>store);
      res.writeHead(result.status,Object.fromEntries(result.headers));
      res.end(await result.text());
      return;
    }
    const file=resolve(site,'.'+decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':''));
    if(!file.startsWith(site+'/'))throw Error();
    const data=await readFile(file);
    res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');
    res.end(data);
  } catch {
    res.writeHead(404,{'Content-Type':'text/html'});
    res.end(await readFile('site/404.html'));
  }
});
server.listen(port,'127.0.0.1',()=>{
  console.log('PlayingMonkey ready at http://127.0.0.1:'+server.address().port);
});
