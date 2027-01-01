// Local diagnostics only. Never expose system metrics or service logs through the tunnel.
import {DatabaseSync} from 'node:sqlite';
import {execFileSync} from 'node:child_process';
import {existsSync, lstatSync, readFileSync, readdirSync, statfsSync} from 'node:fs';
import {availableParallelism, homedir, loadavg} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const minute=60000;
export function newestBackup(dir) {
  let last=0;
  if (!existsSync(dir)) return last;
  for (const item of readdirSync(dir,{withFileTypes:true})) {
    const match=/^rooms-(\d{13})\.sqlite$/.exec(item.name);
    if (item.isFile() && match) last=Math.max(last,Number(match[1]));
  }
  return last;
}

export function assess(sample) {
  const {load,cores,memFree,memTotal,diskFree,diskTotal,backupAge}=sample;
  const alerts=[];
  if (load>=cores) alerts.push('High 5-minute CPU load');
  if (memFree<memTotal*0.1) alerts.push('Low available RAM');
  if (diskFree<Math.max(diskTotal*0.1,1024**3)) alerts.push('Low free disk space');
  if (!(backupAge>=0 && backupAge<=50*minute)) alerts.push('Local backup missing, stale or dated in the future');
  return alerts;
}

export function backupReadable(dir,stamp) {
  if (!stamp) return false;
  const file=join(dir,'rooms-'+stamp+'.sqlite');
  let db;
  try {
    const info=lstatSync(file);
    if (!info.isFile() || info.uid!==process.getuid() || info.mode&0o077) return false;
    db=new DatabaseSync(file,{readOnly:true});
    db.exec('PRAGMA trusted_schema=OFF');
    db.prepare('SELECT key,body FROM snapshots LIMIT 1').get();
    return db.prepare('PRAGMA quick_check(1)').get().quick_check==='ok';
  } catch { return false; }
  finally { db?.close(); }
}

function active(unit) {
  try {
    execFileSync('systemctl',['--user','is-active','--quiet',unit],{timeout:4000,stdio:'ignore'});
    return true;
  } catch { return false; }
}
export function inspect() {
  const root=join(homedir(),'.local/state/playingmonkey-prod');
  const stats=statfsSync(root);
  const mem=readFileSync('/proc/meminfo','utf8');
  const now=Date.now(), last=newestBackup(root+'-backups');
  const sample={
    load:loadavg()[1], cores:availableParallelism(),
    memFree:Number(mem.match(/^MemAvailable:\s+(\d+)/m)[1])*1024,
    memTotal:Number(mem.match(/^MemTotal:\s+(\d+)/m)[1])*1024,
    diskFree:stats.bavail*stats.bsize, diskTotal:stats.blocks*stats.bsize,
    backupAge:last?now-last:Infinity
  };
  const alerts=assess(sample);
  if (last && !backupReadable(root+'-backups',last)) alerts.push('Latest local backup unreadable or permissions too open');
  const units=['playingmonkey-prod.service','playingmonkey-prod-backup.timer','playingmonkey-tunnel.service'];
  for (const unit of units) if (!active(unit)) alerts.push(unit+' is inactive');
  try {
    const result=execFileSync('curl',['--noproxy','*','-fsS','--max-time','4',
      '-H','Host: playingmonkey.in','http://127.0.0.1:8181/healthz'],{encoding:'utf8',timeout:5000,stdio:['ignore','pipe','ignore']});
    if (result.trim()!=='playingmonkey-ok') alerts.push('Unexpected origin response');
  } catch { alerts.push('Local service or SQLite unavailable'); }
  return {sample,alerts};
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const {sample:s,alerts}=inspect();
  const gib=n=>(n/1024**3).toFixed(1);
  const age=n=>Number.isFinite(n)?Math.floor(n/minute)+' min':'missing';
  console.log('5-minute load '+s.load.toFixed(2)+' on '+s.cores+' CPUs | available RAM '+gib(s.memFree)+
    ' GiB | free disk '+gib(s.diskFree)+' GiB | local backup '+age(s.backupAge));
  if (alerts.length) {
    console.error('WARNING: '+alerts.join(', '));
    process.exitCode=1;
  } else console.log('OK: local service, database, tunnel process and scheduled checks.');
}
