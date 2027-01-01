// Operator access via the Ubuntu account only. No HTTP moderation route.
import {homedir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

const name=process.argv[2]==='--production' ? 'playingmonkey-prod' : 'playingmonkey';
const file=join(homedir(),'.local/state',name,'rooms.sqlite');
const db=new DatabaseSync(file,{readOnly:true});
try {
  const reports=db.prepare("SELECT body FROM snapshots WHERE key GLOB 'reports/*' ORDER BY json_extract(body,'$.time') DESC");
  let count=0;
  for(const {body} of reports.iterate()) {
    const {expires,game,reason,time,message}=JSON.parse(body);
    if (expires<=Date.now()) continue;
    console.log(JSON.stringify({time:new Date(time).toISOString(),game,reason,text:message.text}));
    count++;
  }
  console.log(count+' unexpired report(s). Keep this output private.');
} finally {db.close();}
