// Entirely local. No Cloudflare connection and no access to the VM room database.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer,request} from 'node:http';
import {phoneGateway} from '../ops/virtualbox/phone-gateway.mjs';
import {checkLogin,checkPublicDNS} from '../ops/virtualbox/phone-ready.mjs';
import {relayArgs,relayHost} from '../ops/virtualbox/phone-relay.mjs';
import {execFileSync} from 'node:child_process';

const relay = relayArgs(36123);
assert.deepEqual(relay.slice(-3),['-R','80:127.0.0.1:36123','nokey@localhost.run']);
for (const setting of ['StrictHostKeyChecking=yes','IdentityFile=none','IdentityAgent=none','BatchMode=yes'])
  assert.ok(relay.includes(setting));
for (const port of [22,3000,8088]) assert.throws(()=>relayArgs(port));
const banner = 'demo123.lhr.life tunneled with tls termination, https://demo123.lhr.life';
assert.equal(relayHost(banner),'demo123.lhr.life');
assert.equal(relayHost('Welcome to https://localhost.run'),undefined);
assert.equal(relayHost(banner+'.example.org'),undefined);
assert.equal(relayHost(banner.replace('https://demo123','https://wrong')),undefined);
const keyLine = fp=>execFileSync('/bin/bash',['ops/virtualbox/verify-relay.sh',fp,'ssh-ed25519','dummy'],{encoding:'utf8'});
assert.equal(keyLine('SHA256:unknown'),'');
assert.equal(keyLine('SHA256:pG6qrBxubYfWa1Zadu/V0NUgjEDiBds/7e2xzte/QNM'),'localhost.run ssh-ed25519 dummy\n');

const seen = [];
const mock = createServer(async (req,res)=>{
  let body = '';
  for await (const chunk of req) body += chunk;
  seen.push({headers:req.headers,url:req.url,body});
  res.writeHead(200,{'Content-Type':'application/json'}).end('{}');
});
mock.listen(0,'127.0.0.1');
await once(mock,'listening');
const session = {password:'test-only',marker:'this-test'};
const gateway = phoneGateway(session,mock.address().port);
gateway.listen(0,'127.0.0.1');
await once(gateway,'listening');
const host = 'test.invalid';
const origin = 'https://'+host;
const defaults = {host,'x-forwarded-proto':'https',cookie:'ignored', 'content-type':'application/json',
  authorization:'Basic '+Buffer.from('tester:'+session.password).toString('base64')};
function call(path,extra={},method='GET') {
  return new Promise((resolve,reject)=>{
    const req = request({host:'127.0.0.1',port:gateway.address().port,method,path,
      headers:{...defaults,...extra}},res=>{
      res.resume();
      res.on('end',()=>resolve(res.statusCode));
    });
    req.on('error',reject);
    req.end(method==='POST'?'{}':undefined);
  });
}
const originalFetch = globalThis.fetch;
try {
  assert.equal(await call('/'),421);
  session.host = host;
  const probe = () => checkLogin(host,session.marker,new AbortController().signal);
  globalThis.fetch = async ()=>{ throw new Error('DNS',{cause:{code:'ENOTFOUND'}}); };
  assert.match(await probe(),/DNS lookup failed/);
  const assigned = 'phone-test.trycloudflare.com';
  const checkDNS = (name=assigned,marker=session.marker) =>
    checkPublicDNS(name,marker,new AbortController().signal,async (hostname,address)=>{
      assert.equal(hostname,assigned);
      assert.equal(address,'192.0.2.10');
      return {statusCode:401,headers:{'www-authenticate':'Basic realm="PlayingMonkey phone test"',
        'x-playingmonkey-test':session.marker}};
    });
  assert.match(await checkDNS('other.invalid'),/Unexpected test hostname/);
  assert.match(await checkDNS(),/could not be checked/);
  globalThis.fetch = async ()=>Response.json({Status:3});
  assert.match(await checkDNS(),/NXDOMAIN/);
  globalThis.fetch = async ()=>Response.json({Status:0,Answer:[{type:1,data:'bad-address'}]});
  assert.match(await checkDNS(),/no IPv4/);
  globalThis.fetch = async (url,options)=>{
    assert.equal(url,'https://cloudflare-dns.com/dns-query?type=A&name='+assigned);
    assert.deepEqual(options.headers,{accept:'application/dns-json'});
    return Response.json({Status:0,Answer:[{type:1,data:'192.0.2.10'}]});
  };
  assert.equal(await checkDNS(),null);
  assert.match(await checkDNS(assigned,'other-session'),/did not match/);
  globalThis.fetch = async ()=>new Response(null,{status:530});
  assert.match(await probe(),/HTTP 530/);
  globalThis.fetch = async ()=>new Response(null,{status:401,headers:{
    'www-authenticate':'Basic realm="PlayingMonkey phone test"','x-playingmonkey-test':'other-test'
  }});
  assert.match(await probe(),/did not match/);
  globalThis.fetch = async (url,options)=>{
    assert.equal(url,origin+'/');
    assert.equal(options.method,'HEAD');
    assert.equal(options.redirect,'manual');
    assert.equal(options.headers,undefined);
    return new Promise((resolve,reject)=>{
      request({host:'127.0.0.1',port:gateway.address().port,method:'HEAD',
        headers:{host,'x-forwarded-proto':'https'}},res=>{
        res.resume();
        resolve(new Response(null,{status:res.statusCode,headers:res.headers}));
      }).on('error',reject).end();
    });
  };
  assert.equal(await probe(),null);
  assert.equal(await call('/',{host:'other.invalid'}),421);
  assert.equal(await call('/',{'x-forwarded-proto':'http'}),421);
  assert.equal(await call('/',{authorization:''}),401);
  assert.equal(await call('/api/rooms',{origin,authorization:'Basic invalid'},'POST'),401);
  assert.equal(await call('/api/rooms',{},'POST'),403);
  assert.equal(await call('/api/rooms',{origin:'https://other.invalid'},'POST'),403);
  assert.equal(await call('/other',{origin},'POST'),405);
  assert.equal(await call('/api/rooms',{origin,'content-type':'text/plain'},'POST'),415);
  assert.equal(seen.length,0);
  assert.equal(await call('/games/chess/'),200);
  assert.equal(await call('/api/rooms',{origin},'POST'),200);
  assert.equal(seen.length,2);
  for (const {headers} of seen) {
    assert.equal(headers.host,'127.0.0.1:'+mock.address().port);
    assert.equal(headers.authorization,undefined);
    assert.equal(headers.cookie,undefined);
    assert.equal(headers['x-forwarded-proto'],undefined);
  }
  assert.equal(seen[1].headers.origin,'http://'+seen[1].headers.host);
  assert.equal(seen[1].body,'{}');
  console.log('Phone test DNS, login, HTTPS, host and room origin checks passed.');
} finally {
  globalThis.fetch = originalFetch;
  gateway.close();
  mock.close();
}
