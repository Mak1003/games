// Short-lived test only. Neither the live site nor the VM's Nginx config changes.
import {createServer, request} from 'node:http';
import {timingSafeEqual} from 'node:crypto';

export function phoneGateway(session, port=8088) {
  const expected = Buffer.from('Basic ' + Buffer.from('tester:'+session.password).toString('base64'));
  return createServer({requestTimeout:15000, headersTimeout:10000}, (req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    const reject = status => res.writeHead(status).end();
    const {host,origin,authorization} = req.headers;
    if (!session.host || host !== session.host || req.headers['x-forwarded-proto'] !== 'https')
      return reject(421);
    const rooms = req.url === '/api/rooms';
    if (!req.url.startsWith('/') || req.url.startsWith('//')) return reject(400);
    if (rooms ? req.method !== 'POST' : !['GET','HEAD'].includes(req.method)) return reject(405);
    if ((rooms || origin) && origin !== 'https://'+session.host) return reject(403);

    const supplied = Buffer.from(authorization || '');
    if (supplied.length !== expected.length || !timingSafeEqual(supplied,expected)) {
      // A public, per-run marker lets the launcher identify its own login prompt.
      if (req.method === 'HEAD' && session.marker) res.setHeader('X-PlayingMonkey-Test',session.marker);
      res.setHeader('WWW-Authenticate','Basic realm="PlayingMonkey phone test"');
      return reject(401);
    }

    // Only translate an already validated origin. Never forward login data,
    // cookies, client-selected destinations or arbitrary forwarding headers.
    const headers = {};
    if (rooms) {
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') return reject(415);
      headers.origin = 'http://127.0.0.1:'+port;
      headers['content-type'] = 'application/json';
    }
    const upstream = request({host:'127.0.0.1', port, path:req.url, method:req.method,
      headers, timeout:15000}, response=>{
      for (const name of ['content-type','x-content-type-options','permissions-policy'])
        if (response.headers[name]) res.setHeader(name,response.headers[name]);
      res.writeHead(response.statusCode);
      response.on('error',()=>res.destroy()).pipe(res);
    });
    upstream.on('timeout',()=>upstream.destroy());
    upstream.on('error',()=>{ if (!res.headersSent) reject(502); else res.destroy(); });
    res.on('close',()=>upstream.destroy());
    req.on('error',()=>upstream.destroy());
    if (rooms) req.pipe(upstream);
    else upstream.end();
  });
}
