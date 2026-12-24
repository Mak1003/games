// Use the SDK's local emulator. Never connect to a deployed store.
import {queueChecks} from './phase2b.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {getStore} from '@netlify/blobs';
import {BlobsServer} from '@netlify/blobs/server';
import {append,latest,expire,lifetime} from '../server/snapshots.mjs';

const directory=await mkdtemp(join(tmpdir(),'pixelrush-blobs-'));
const token=randomUUID();
const server=new BlobsServer({directory,token});
try {
  const {address}=await server.start();
  const store=getStore({name:'test',siteID:randomUUID(),token,edgeURL:address,uncachedEdgeURL:address,consistency:'strong'});
  const code='TESTABCDE2';
  const initial={moves:[],expires:Date.now()+lifetime};
  assert.equal(await append(store,code,0,initial),true);
  assert.equal(await append(store,code,0,{...initial,moves:[4]}),false);
  assert.deepEqual((await latest(store,code)).room,initial);
  for(let i=1;i<=11;i++) assert.ok(await append(store,code,i,{...initial,moves:[i]}));
  for(const hint of [undefined,0,3,11,90]) assert.equal((await latest(store,code,hint)).revision,11);
  await expire(store);
  assert.equal((await store.list()).blobs.length,12);
  await expire(store,initial.expires);
  assert.equal((await store.list()).blobs.length,0);
  await queueChecks(store);
  console.log('Netlify Blobs emulator passed create-only writes, reconnect and cleanup.');
} finally {
  await server.stop();
  await rm(directory,{recursive:true,force:true});
}
