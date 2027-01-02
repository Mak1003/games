// Only short-lived, user-authorized grants stay in RAM. No OAuth token, file ID
// or game save is written to SQLite, logs or the server's backup directory.
import {createHash,randomBytes} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {gzipSync,gunzipSync} from 'node:zlib';
import catalog from '../../site/catalog.js';
import progressRules from '../../site/progress.js';

const {merge}=progressRules(catalog.allGames);
const name='playingmonkey-v1.json.gz';
const files='https://www.googleapis.com/drive/v3/files';
const upload='https://www.googleapis.com/upload/drive/v3/files';
const limit=16384;
const hash=s=>createHash('sha256').update(s).digest('hex');
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const reconnect=()=>fail(401,'Connect Google Drive again to resume syncing.');
const damaged=()=>fail(409,'Could not read the cloud save. Your files were left unchanged.');
const unavailable=()=>fail(503,'Google Drive could not sync right now. Try again.');
const slot=(id,subject)=>hash('player-save:'+id+':'+subject).slice(0,32);
function checked(value){
  if(!value||value.version!==1||!['levels','best','hearts'].every(k=>
    value[k]&&typeof value[k]==='object'&&!Array.isArray(value[k])))damaged();
  return merge(value);
}
async function read(res){
  if(Number(res.headers.get('content-length'))>limit)damaged();
  const chunks=[];
  let length=0;
  for await(const chunk of res.body){
    if((length+=chunk.length)>limit)damaged();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

// A 403 can mean project configuration, a Workspace policy, storage, rate
// limits or the user's grant. Keep upstream messages and identifiers private.
async function denied(res,operation,disconnect){
  let error;
  try{error=JSON.parse((await read(res)).toString()).error;}catch{}
  const codes=new Set();
  for(const entries of [error?.details,error?.errors]){
    if(Array.isArray(entries))for(const row of entries)codes.add(row?.reason);
  }
  const has=(...items)=>items.some(item=>codes.has(item));
  const blocked=message=>fail(424,message);
  if(has('SERVICE_DISABLED','accessNotConfigured','serviceDisabled'))
    blocked('The Google Drive API is disabled for PlayingMonkey. After it is enabled, wait a few minutes and retry.');
  if(has('storageQuotaExceeded','STORAGE_QUOTA_EXCEEDED'))
    blocked('Google Drive is full. Free up space in your Drive, then retry.');
  if(has('domainPolicy','adminPolicyEnforced','ORG_RESTRICTION_VIOLATION','ACCESS_BLOCKED_BY_ADMIN'))
    blocked('Your organization blocks Drive access. Ask your Google Workspace administrator about PlayingMonkey.');
  if(has('rateLimitExceeded','userRateLimitExceeded','RATE_LIMIT_EXCEEDED','quotaExceeded','dailyLimitExceeded'))
    fail(429,'Google Drive has limited requests. Please try again later.');
  if(has('ACCESS_TOKEN_SCOPE_INSUFFICIENT','insufficientPermissions')||
      res.headers.get('www-authenticate')?.includes('insufficient_scope')){
    disconnect();
    fail(403,'Reconnect Google Drive and allow PlayingMonkey to manage its own app data.');
  }
  if(has('appNotAuthorizedToFile','insufficientFilePermissions'))
    blocked('Google Drive denied access to this save. Check the app permissions on your linked Google account.');
  blocked('Google Drive denied the '+operation+' request (403). Check that Drive is enabled for this account and PlayingMonkey.');
}

export function driveSaves(clientId,transport=fetch){
  const grants=new Map(),locks=new Set();
  function remove(key){
    const old=grants.get(key);
    if(old){clearTimeout(old.timer);old.controller.abort();grants.delete(key);}
  }
  function forget(id){
    for(const [key,g] of grants)if(g.id===id)remove(key);
  }
  function current(session,subject){
    const g=grants.get(session.hash);
    if(!g)return;
    if(g.id===session.id && g.subject===subject && g.until>Date.now())return g;
    remove(session.hash);
  }
  function info(session,subject){
    const grant=current(session,subject);
    return {clientId,slot:slot(session.id,subject),grant:grant?.key,until:grant?.until,serverTime:Date.now()};
  }
  async function run(session,subject,data,stillLinked){
    const {hash:key,id}=session;
    if(!subject||data.slot!==slot(id,subject))fail(403,'Sign in with the linked player again.');
    if(data.action==='cloudPause'){remove(key);return {paused:true};}
    if(locks.has(subject))fail(429,'Another device is syncing. Try again in a moment.');
    locks.add(subject);
    try{
      const connect=data.action==='cloudConnect';
      let g=current(session,subject);
      if(connect){
        const token=data.access;
        if(typeof token!=='string'||!/^[-A-Za-z0-9._~+/=]{10,4096}$/.test(token))fail(400,'Missing Drive permission.');
        g={id,subject,token,controller:new AbortController(),key:randomBytes(12).toString('hex'),
          until:Date.now()+1000*(Math.min(3600,Number(data.expires)||0)-30)};
        if(!Number.isFinite(g.until)||g.until<=Date.now())reconnect();
      }else if(!g||data.grant!==g.key)reconnect();
      const deadline=AbortSignal.timeout(10000);
      async function request(url,method='GET',body,type){
        if(!stillLinked()||g.controller.signal.aborted||Date.now()>=g.until)reconnect();
        const headers={Authorization:'Bearer '+g.token};
        if(type)headers['Content-Type']=type;
        const res=await transport(url,{method,body,headers,redirect:'error',cache:'no-store',
          signal:AbortSignal.any([g.controller.signal,deadline])});
        const disconnect=()=>{if(grants.get(key)===g)remove(key);};
        if(res.status===401){disconnect();reconnect();}
        if(res.status===403){
          const operation=connect?'account check':method==='DELETE'?'delete':method!=='GET'?'upload':
            url.startsWith(files+'?')?'file list':'download';
          await denied(res,operation,disconnect);
        }
        if(res.status===429)fail(429,'Google Drive is busy. Please try again later.');
        if(!res.ok)unavailable();
        return res;
      }
      if(connect){
        const user=await (await request('https://openidconnect.googleapis.com/v1/userinfo')).json();
        if(typeof user.sub!=='string'||hash('google:'+user.sub)!==subject)
          fail(403,'Choose the same Google account you linked to PlayingMonkey.');
        if(!stillLinked())reconnect();
        if(grants.size>=2000)unavailable();
        remove(key);
        g.timer=setTimeout(()=>remove(key),g.until-Date.now()).unref();
        grants.set(key,g);
        return info(session,subject);
      }
      if(!['cloudSync','cloudErase'].includes(data.action))fail(400,'Unknown save action.');
      const params=new URLSearchParams({spaces:'appDataFolder',q:"name = '"+name+"' and trashed = false",
        fields:'nextPageToken,incompleteSearch,files(id)',pageSize:2});
      const list=await (await request(files+'?'+params)).json();
      if(!Array.isArray(list.files)||list.nextPageToken||list.incompleteSearch||list.files.length>1)damaged();
      const file=list.files[0]?.id;
      if(list.files.length&&(typeof file!=='string'||!/^[-\w]{1,256}$/.test(file)))damaged();
      if(data.action==='cloudErase'){
        if(data.confirm!==true)fail(400,'Confirm cloud deletion.');
        if(file)await request(files+'/'+file,'DELETE');
        forget(id);
        return {erased:true};
      }
      const local=checked(data.progress);
      let remote=merge();
      if(file){
        const bytes=await read(await request(files+'/'+file+'?alt=media'));
        try{
          const original=JSON.parse(gunzipSync(bytes,{maxOutputLength:limit}).toString());
          remote=checked(original);
          // Do not silently rewrite unknown records or discard unsupported fields.
          if(!isDeepStrictEqual(original,JSON.parse(JSON.stringify(remote))))damaged();
        }
        catch{damaged();}
      }
      const progress=merge(remote,local);
      if(JSON.stringify(progress)!==JSON.stringify(remote)){
        const bytes=gzipSync(JSON.stringify(progress));
        if(file)await request(upload+'/'+file+'?uploadType=media','PATCH',bytes,'application/gzip');
        else{
          const boundary='pm'+randomBytes(16).toString('hex');
          const meta=JSON.stringify({name,parents:['appDataFolder'],mimeType:'application/gzip'});
          const body=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+meta+
            '\r\n--'+boundary+'\r\nContent-Type: application/gzip\r\n\r\n'),bytes,Buffer.from('\r\n--'+boundary+'--\r\n')]);
          await request(upload+'?uploadType=multipart','POST',body,'multipart/related; boundary='+boundary);
        }
      }
      if(!stillLinked()||current(session,subject)!==g)reconnect();
      return {progress};
    }catch(e){
      if(e.status)throw e;
      unavailable();
    }finally{locks.delete(subject);}
  }
  return {run,info,remove,forget};
}
