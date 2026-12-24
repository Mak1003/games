// A snapshot is an immutable file. The next filename is claimed exactly once.
// There is no shared "latest" pointer or overwrite of an existing game file.
export const lifetime=3*60*60*1000;

// The filesystem emulator checks a condition before an asynchronous rename.
// Order writes to a key within this process. Storage conditions still protect
// the same key across independent function instances.
const pending=new Map();
export async function conditionalWrite(store,key,value,options) {
  const result=(pending.get(key)??Promise.resolve()).catch(()=>{}).then(()=>store.setJSON(key,value,options));
  pending.set(key,result);
  try { return await result; }
  finally { if (pending.get(key)===result) pending.delete(key); }
}

export async function append(store,code,revision,room) {
  if (Date.now()>=room.expires) return false;
  const result=await conditionalWrite(store,code+'/'+revision,room,{onlyIfNew:true});
  return result.modified;
}

export async function latest(store,code,hint) {
  const prefix=code+'/';
  const read=n=>store.get(prefix+n,{type:'json'});
  // A browser's revision is only a lookup hint. A stale view cannot claim
  // an already occupied position, and the server always reads its own data.
  if (Number.isSafeInteger(hint) && hint>=0 && hint<1000000) {
    const [room,next]=await Promise.all([read(hint),read(hint+1)]);
    if (room && !next) return {room,revision:hint};
  }
  const {blobs}=await store.list({prefix});
  const revision=blobs.reduce((last,{key})=>Math.max(last,Number(key.slice(prefix.length))),-1);
  if (revision<0) return null;
  const room=await read(revision);
  return room ? {room,revision} : null;
}

export async function expire(store,now=Date.now()) {
  const {blobs}=await store.list();
  const rooms=new Map();
  for (const {key} of blobs) {
    if (key.startsWith('queue/')) {
      const slot=await store.getWithMetadata(key,{type:'json'});
      if (slot?.data.code && slot.data.expires<=now)
        await conditionalWrite(store,key,{expires:0},{onlyIfMatch:slot.etag});
      continue;
    }
    if (key.startsWith('live/') || key.startsWith('reports/')) {
      const record=await store.get(key,{type:'json'});
      if (record?.expires<=now) await store.delete(key);
      continue;
    }
    if (!/^[A-HJ-NP-Z2-9]{10}\/\d+$/.test(key)) continue;
    const [code]=key.split('/');
    if (!rooms.has(code)) rooms.set(code,[]);
    rooms.get(code).push(key);
  }
  // Keep the initial file until the others are gone so cleanup can resume
  // if an invocation times out. Every snapshot also carries its own expiry.
  const entries=rooms.entries();
  async function worker(){
    for (const [code,keys] of entries) {
      const first=code+'/0';
      const room=await store.get(first,{type:'json'});
      if (!room || !(room.expires<=now)) continue;
      const rest=keys.filter(key=>key!==first);
      for (let i=0;i<rest.length;i+=5)
        await Promise.all(rest.slice(i,i+5).map(key=>store.delete(key)));
      await store.delete(first);
    }
  }
  await Promise.all(Array.from({length:4},worker));
}
