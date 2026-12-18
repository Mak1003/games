// Local-only server. No credentials or hosted database access.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {handleRoom} from '../server/rooms.mjs';

const db=new PGlite();
await db.exec(await readFile('netlify/database/migrations/20261218161500_private_rooms.sql','utf8'));
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.wasm':'application/wasm',
  '.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.json':'application/json',
  '.xml':'application/xml','.txt':'text/plain','.png':'image/png'};
const site=resolve('site');
const port=Number(process.env.PORT||3000);
createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://'+req.headers.host);
    if(url.pathname==='/api/rooms'){
      const request=new Request(url,{method:req.method,headers:req.headers,
        ...(req.method==='POST'?{body:req,duplex:'half'}:{})});
      const result=await handleRoom(request,()=>db);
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
}).listen(port,'127.0.0.1',()=>console.log('PixelRush ready at http://127.0.0.1:'+port));
