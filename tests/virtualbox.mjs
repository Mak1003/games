// Exercise actual restarts in a temporary Linux home, separate from the user's DB.
import {queueChecks,api} from './phase2b.mjs';
import {sqliteStore} from '../scripts/sqlite-store.mjs';
import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import {once} from 'node:events';
import {copyFile, mkdtemp, readdir, rename, rm, stat, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {lifetime} from '../server/snapshots.mjs';

const home = await mkdtemp(join(tmpdir(), 'playingmonkey-vm-'));
const file = join(home, '.local/state/playingmonkey/rooms.sqlite');
const backups = join(home, '.local/state/playingmonkey-backups');
const takeBackup = () => execFileSync(process.execPath, ['ops/virtualbox/backup.mjs'], {
  env:{...process.env, HOME:home}, stdio:'pipe'
});
let server, origin, code;
async function start() {
  server = spawn(process.execPath, ['scripts/local.mjs','--persist'], {
    env:{...process.env, HOME:home, PORT:'0'}, stdio:['ignore','pipe','inherit']
  });
  try {
    const [line] = await once(server.stdout, 'data', {signal:AbortSignal.timeout(10000)});
    origin = String(line).trim().match(/http:\/\/127\.0\.0\.1:\d+$/)?.[0];
    assert.ok(origin, 'Expected a loopback address');
  } catch (err) { await stop(); throw err; }
}
async function stop() {
  if (!server || server.exitCode !== null || server.signalCode) return;
  const exited = once(server, 'exit');
  server.kill();
  await exited;
}
async function send(player, action, extra={}, status=200) {
  const response = await fetch(origin+'/api/rooms', {
    method:'POST', headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({token:player.repeat(48),game:'chess',code,action,...extra})
  });
  assert.equal(response.status,status,action);
  return response.json();
}
try {
  await start();
  code = (await send('a','create')).code;
  await send('b','join');
  await send('a','move',{move:'e2e4',ply:0});
  await send('b','chat',{index:0});
  takeBackup(); // Snapshot a running server without interrupting play.
  assert.deepEqual((await send('a','sync')).moves,['e2e4']);
  await stop();

  assert.equal((await stat(join(home,'.local/state/playingmonkey'))).mode & 0o077,0);
  const db = new DatabaseSync(file);
  const rows = db.prepare('SELECT key,body FROM snapshots').all();
  assert.equal(rows.length,4);
  assert.ok(!rows.some(row=>row.body.includes('a'.repeat(48))));
  assert.throws(()=>db.prepare('INSERT INTO snapshots VALUES (?,?)').run(rows[0].key,'{}'), /UNIQUE/);
  const expires = JSON.parse(rows[0].body).expires;
  assert.ok(expires > Date.now() && expires <= Date.now()+lifetime);
  // Simulate a second room that expired while Ubuntu was powered down.
  db.prepare('INSERT INTO snapshots VALUES (?,?)').run('ABCDEFGH23/0','{"expires":1}');
  db.close();

  const old = 'rooms-' + (Date.now()-lifetime) + '.sqlite';
  await writeFile(join(backups,old),'');
  await writeFile(join(backups,'unrelated.sqlite'),'');
  takeBackup();
  const files = (await readdir(backups)).sort();
  assert.equal(files.length,3);
  assert.ok(!files.includes(old) && files.includes('unrelated.sqlite'));
  const latest = join(backups,files[1]);
  assert.equal((await stat(backups)).mode & 0o777,0o700);
  assert.equal((await stat(latest)).mode & 0o777,0o600);
  const savedCopy = new DatabaseSync(latest,{readOnly:true});
  assert.deepEqual(savedCopy.prepare('SELECT key,body FROM snapshots').all(),rows);
  savedCopy.close();
  const original = new DatabaseSync(file,{readOnly:true});
  assert.equal(original.prepare('SELECT count(*) AS n FROM snapshots').get().n,5);
  original.close();

  await start();
  assert.equal((await fetch(origin+'/.local/state/playingmonkey/rooms.sqlite')).status,404);
  await send('c','sync',{},403);
  const game = await send('b','sync');
  assert.equal(game.seat,1);
  assert.equal(game.messages[0].text,'Good luck!');
  assert.deepEqual(game.moves,['e2e4']);
  await send('b','move',{move:'e7e5',ply:1});
  assert.deepEqual((await send('a','sync')).moves,['e2e4','e7e5']);
  await stop();

  const reopened = new DatabaseSync(file,{readOnly:true});
  const saved = reopened.prepare('SELECT body FROM snapshots').all();
  assert.equal(saved.length,5);
  assert.ok(saved.every(row=>JSON.parse(row.body).expires===expires));
  reopened.close();

  // Simulate losing the database and restoring a prior turn in this test home.
  await rename(file,file+'.saved');
  assert.throws(takeBackup);
  await writeFile(file,'bad database');
  assert.throws(takeBackup);
  assert.deepEqual((await readdir(backups)).sort(),files);
  await copyFile(latest,file);
  await start();
  await send('c','sync',{},403);
  const restored = await send('b','sync');
  assert.deepEqual(restored.moves,['e2e4']);
  assert.equal(restored.messages[0].text,'Good luck!');
  await send('b','move',{move:'e7e5',ply:1});
  await stop();
  const previousHome=process.env.HOME;
  process.env.HOME=home;
  const sqlite=sqliteStore();
  try {
    await queueChecks(sqlite);
    const call=api(sqlite,'minesweeper');
    const test=(await call('a','create')).code;
    await call('b','join',test);
    const sent=await call('a','chat',test,{index:1});
    await call('b','report',test,{id:sent.messages[0].id,reason:'Spam'});
    const review=execFileSync(process.execPath,['scripts/reports.mjs'],{encoding:'utf8'});
    assert.ok(review.includes('Nice move!') && !review.includes(test));
  }
  finally { sqlite.close(); process.env.HOME=previousHome; }
  console.log('VM restart, private seats, moves, quick chat, expiry, cleanup and backup recovery passed.');
} finally {
  await stop();
  await rm(home,{recursive:true,force:true});
}
