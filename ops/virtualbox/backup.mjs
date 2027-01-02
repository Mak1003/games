// Read the live SQLite database through its online backup API.
import {chmodSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, unlinkSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {backup, DatabaseSync} from 'node:sqlite';
import {lifetime} from '../../server/snapshots.mjs';

process.umask(0o077);
const state = join(homedir(), '.local/state');
const name = process.argv[2]==='--production' ? 'playingmonkey-prod' : 'playingmonkey';
const root = join(state, name+'-backups');
mkdirSync(root, {mode:0o700, recursive:true});
if (!lstatSync(root).isDirectory()) throw Error('Expected a private backup directory.');
chmodSync(root, 0o700);
const now = Date.now();

// Remove only this job's expired backups, even if the live file is unavailable.
for (const entry of readdirSync(root, {withFileTypes:true})) {
  const match = /^rooms-(\d{13})\.sqlite$/.exec(entry.name);
  if (entry.isFile() && match && Number(match[1]) <= now - lifetime)
    unlinkSync(join(root, entry.name));
  // A power loss can leave an unfinished copy behind.
  const pending = /^\.pending-(\d{13})-[a-zA-Z0-9]{6}$/.exec(entry.name);
  if (entry.isDirectory() && pending && Number(pending[1]) <= now - lifetime)
    rmSync(join(root, entry.name), {recursive:true});
}

const temp = mkdtempSync(join(root, '.pending-' + now + '-'));
const file = join(temp, 'rooms.sqlite');
try {
  const live = new DatabaseSync(join(state, name, 'rooms.sqlite'), {readOnly:true});
  try {
    live.exec('PRAGMA busy_timeout=3000');
    await backup(live, file);
  } finally { live.close(); }

  const copy = new DatabaseSync(file);
  try {
    copy.exec('PRAGMA secure_delete=ON');
    if (copy.prepare("SELECT 1 FROM snapshots WHERE json_type(body,'$.expires') IS NOT 'integer' LIMIT 1").get())
      throw Error('Invalid room expiry. Backup rejected.');
    // Recovered accounts must sign in again. Never revive old session cookies or invitations.
    if (name==='playingmonkey-prod' && copy.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='sessions'").get())
      copy.exec('DELETE FROM sessions; DELETE FROM invites;');
    copy.prepare("DELETE FROM snapshots WHERE json_extract(body,'$.expires') <= ?").run(Date.now());
  } finally { copy.close(); }

  // Reopen the standalone file before making it available for recovery.
  const check = new DatabaseSync(file, {readOnly:true});
  try {
    if (check.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok')
      throw Error('SQLite integrity check failed.');
    if (check.prepare('PRAGMA foreign_key_check').get()) throw Error('Broken account references in backup.');
    check.prepare('SELECT key,body FROM snapshots LIMIT 1').get();
  } finally { check.close(); }
  chmodSync(file, 0o600);
  renameSync(file, join(root, 'rooms-' + now + '.sqlite'));
  console.log(name+' room backup verified.');
} finally {
  rmSync(temp, {recursive:true, force:true});
}
