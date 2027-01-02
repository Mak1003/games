// Single-machine storage for the Ubuntu server. Never put the DB in site/.
import {mkdirSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

import {playerStore} from './players.mjs';

export function sqliteStore({players=false,temporary=false,production=false,google=null,drive=null}={}) {
  if (production && temporary) throw Error('Production requires persistent storage.');
  const dir = join(homedir(), '.local', 'state', production?'playingmonkey-prod':'playingmonkey');
  if(!temporary)mkdirSync(dir, {recursive:true, mode:0o700});
  const db = new DatabaseSync(temporary?':memory:':join(dir,players&&!production?'pilot.sqlite':'rooms.sqlite'));
  db.exec(`
    PRAGMA busy_timeout=3000;
    PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS snapshots (
      key TEXT PRIMARY KEY,
      body TEXT NOT NULL
    ) WITHOUT ROWID;
  `);
  const accounts=players?playerStore(db,google,drive):null;
  // An insert either claims a new revision or leaves the existing one intact.
  const insert = db.prepare('INSERT INTO snapshots VALUES (?, ?) ON CONFLICT(key) DO NOTHING');
  const update = db.prepare('UPDATE snapshots SET body=? WHERE key=? AND body=?');
  const heartbeat = db.prepare('INSERT INTO snapshots VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET body=excluded.body');
  const read = db.prepare('SELECT body FROM snapshots WHERE key=?');
  const list = db.prepare('SELECT key FROM snapshots WHERE substr(key,1,length(?))=?');
  const remove = db.prepare('DELETE FROM snapshots WHERE key=?');
  return {
    accounts,
    async get(key) {
      const row = read.get(key);
      return row ? JSON.parse(row.body) : null;
    },
    async getWithMetadata(key) {
      const row=read.get(key);
      return row ? {data:JSON.parse(row.body),etag:row.body} : null;
    },
    async setJSON(key, value, options) {
      if (options?.onlyIfMatch && key.startsWith('queue/'))
        return {modified:update.run(JSON.stringify(value),key,options.onlyIfMatch).changes===1};
      if (key.startsWith('live/')) return {modified:heartbeat.run(key,JSON.stringify(value)).changes===1};
      if (!options?.onlyIfNew) throw Error('Room snapshots are write-once');
      const save=()=>insert.run(key,JSON.stringify(value)).changes===1;
      if(!accounts || !value.accounts)return {modified:save()};
      db.exec('BEGIN IMMEDIATE');
      try {
        const modified=save();
        if(modified)accounts.record(key.split('/')[0],value);
        db.exec('COMMIT');
        return {modified};
      } catch(error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    async list({prefix=''}={}) {
      return {blobs:list.all(prefix, prefix)};
    },
    async delete(key) { remove.run(key); },
    close() { db.close(); }
  };
}
