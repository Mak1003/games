// Single-process SQLite account store. Keep all identity lookups on the server.
import {createHash,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import catalog from '../site/catalog.js';

// Old results still count, but never send clients to a retired room or game page.
const activeGames=new Set(catalog.classics.map(g=>g.id));

const derive=promisify(scrypt);
const random=()=>randomBytes(32).toString('hex');
const digest=s=>createHash('sha256').update(s).digest('hex');
const day=86400000;
const validName=s=>typeof s==='string' && /^[A-Za-z][A-Za-z0-9_]{2,17}$/.test(s);
const validPassword=s=>typeof s==='string' && s.length>=12 && s.length<=128;
const validAvatar=n=>Number.isInteger(n) && n>=0 && n<6;
function reject(status,message){throw Object.assign(new Error(message),{status});}
function reply(body,status=200,cookie){
  const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
  if(cookie)headers['Set-Cookie']=cookie;
  return Response.json(body,{status,headers});
}

export function playerStore(db,google=null,drive=null){
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS players(
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      salt TEXT NOT NULL, verifier BLOB NOT NULL, avatar INTEGER NOT NULL, listed INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS google_links(
      subject TEXT PRIMARY KEY,
      player INTEGER NOT NULL UNIQUE REFERENCES players ON DELETE CASCADE,
      google_only INTEGER NOT NULL CHECK(google_only IN (0,1))
    );
    CREATE TABLE IF NOT EXISTS sessions(
      hash TEXT PRIMARY KEY, player INTEGER REFERENCES players ON DELETE CASCADE, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS friends(
      sender INTEGER REFERENCES players ON DELETE CASCADE, recipient INTEGER REFERENCES players ON DELETE CASCADE,
      accepted INTEGER DEFAULT 0, PRIMARY KEY(sender,recipient), CHECK(sender<>recipient)
    );
    CREATE TABLE IF NOT EXISTS invites(
      sender INTEGER, recipient INTEGER, code TEXT, game TEXT, expires INTEGER,
      PRIMARY KEY(sender,recipient,code),
      FOREIGN KEY(sender) REFERENCES players ON DELETE CASCADE,
      FOREIGN KEY(recipient) REFERENCES players ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS results(
      match TEXT, player INTEGER REFERENCES players ON DELETE CASCADE,
      game TEXT, outcome TEXT, ended INTEGER, PRIMARY KEY(match,player)
    );
    CREATE INDEX IF NOT EXISTS incoming_friends ON friends(recipient);
    CREATE INDEX IF NOT EXISTS incoming_invites ON invites(recipient,expires);
    CREATE INDEX IF NOT EXISTS room_invites ON invites(code);
    CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
    CREATE INDEX IF NOT EXISTS player_history ON results(player,ended);
  `);
  const sql=q=>db.prepare(q);
  const get=(q,...args)=>sql(q).get(...args);
  const run=(q,...args)=>sql(q).run(...args);
  // Keep a stable ID across restarts. Re-sending after a decline is a new event.
  if(!sql('PRAGMA table_info(friends)').all().some(c=>c.name==='notice'))
    db.exec('ALTER TABLE friends ADD COLUMN notice TEXT');
  run('UPDATE friends SET notice=hex(randomblob(16)) WHERE notice IS NULL');
  if(!sql('PRAGMA table_info(players)').all().some(c=>c.name==='requests'))
    db.exec('ALTER TABLE players ADD COLUMN requests INTEGER NOT NULL DEFAULT 1');
  const secure=req=>new URL(req.url).protocol==='https:';
  const cookieName=req=>secure(req)?'__Host-pm_session':'pm_session_'+(new URL(req.url).port||'local');
  function identify(req){
    const cookie=(req.headers.get('cookie')||'').split(/;\s*/).find(c=>c.startsWith(cookieName(req)+'='));
    if(!cookie)return null;
    const hash=digest(cookie.slice(cookie.indexOf('=')+1));
    return get('SELECT player AS id,hash FROM sessions WHERE hash=? AND expires>?',hash,Date.now());
  }
  function cleanup(){
    google?.cleanup();
    run('DELETE FROM sessions WHERE expires<=?',Date.now());
    run('DELETE FROM invites WHERE expires<=?',Date.now());
  }
  // Save the end of a game and its outcome in a single transaction.
  function record(code,room){
    if(room.closed || room.players.filter(Boolean).length===(room.party?.size??2))
      run('DELETE FROM invites WHERE code=?',code);
    else {
      const present=room.players.filter(Boolean).map(k=>room.accounts?.[k]);
      for(const {sender} of sql('SELECT DISTINCT sender FROM invites WHERE code=?').all(code)){
        if(!present.includes(sender))run('DELETE FROM invites WHERE code=? AND sender=?',code,sender);
      }
    }
    if(!room.accounts || !room.done || room.resigned!=null || room.party?.out.length)return;
    const winner=room.party?.winner??room.puzzle?.winner??room.strategy?.winner??room.winner;
    const ids=room.players.map(k=>room.accounts[k]);
    if(!Number.isInteger(winner) || new Set(ids).size!==ids.length ||
       ids.some(id=>!id||!get('SELECT id FROM players WHERE id=?',id)))return;
    const now=Date.now(),match=digest(code+'/'+room.round);
    ids.forEach((id,i)=>run('INSERT OR IGNORE INTO results VALUES(?,?,?,?,?)',match,id,room.game,
      winner===-1?'Draw':i===winner?'Win':'Loss',now));
  }
  function social(id){
    const friends=sql(`SELECT p.name,p.avatar,f.accepted,f.notice,(recipient=?) AS incoming FROM friends f
      JOIN players p ON p.id=CASE WHEN sender=? THEN recipient ELSE sender END
      WHERE sender=? OR recipient=? ORDER BY p.name`).all(id,id,id,id);
    const invites=sql(`SELECT p.name,p.avatar,i.code,i.game,i.expires FROM invites i JOIN players p ON p.id=i.sender
      WHERE i.recipient=? AND i.expires>? ORDER BY i.expires DESC`).all(id,Date.now()).filter(i=>activeGames.has(i.game));
    for(const item of invites)
      item.notice=digest(JSON.stringify([item.name,item.code,item.expires,id]));
    return {friends,invites};
  }
  function snapshot(id,weekly,session){
    const now=new Date();
    const monday=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-(now.getUTCDay()+6)%7);
    const board=sql(`SELECT p.name,p.avatar,count(*) AS wins FROM players p JOIN results r ON r.player=p.id
      WHERE listed=1 AND outcome='Win' AND ended>=? GROUP BY p.id ORDER BY wins DESC,p.name LIMIT 50`).all(weekly?monday:0);
    if(!id)return google?{board,googleEnabled:true}:{board};
    const me=get('SELECT name,avatar,listed,requests FROM players WHERE id=?',id);
    const link=get('SELECT subject,google_only FROM google_links WHERE player=?',id);
    if(link && drive && session)me.cloud=drive.info(session,link.subject);
    me.googleLinked=!!link;
    me.googleOnly=!!link?.google_only;
    const stats=get("SELECT count(*) AS played,count(*) FILTER(WHERE outcome='Win') AS wins FROM results WHERE player=?",id);
    const history=sql('SELECT game,outcome,ended FROM results WHERE player=? ORDER BY ended DESC LIMIT 10').all(id).filter(r=>activeGames.has(r.game));
    return {me,stats,history,...social(id),board,googleEnabled:!!google};
  }
  // Bound the CPU and memory used by sign-in attempts on this private VM.
  let active=0;
  const attempts=[];
  async function verify(password,salt){
    if(!validPassword(password))reject(400,'Use 12–128 characters for your password.');
    while(attempts.length && attempts[0]<Date.now()-60000)attempts.shift();
    if(active>=2 || attempts.length>=30)reject(429,'Too many attempts. Try again in a minute.');
    attempts.push(Date.now());
    active++;
    try{return await derive(password,salt,64,{N:131072,r:8,p:1,maxmem:160*1024*1024});}
    finally{active--;}
  }
  function relationship(id,data){
    const other=validName(data.name) && get('SELECT id FROM players WHERE name=?',data.name)?.id;
    if(!other||other===id)reject(400,'Enter another player’s exact name.');
    const pair=[id,other,other,id];
    const where='(sender=? AND recipient=?) OR (sender=? AND recipient=?)';
    const link=get('SELECT * FROM friends WHERE '+where,...pair);
    if(data.action==='request'){
      if(link)reject(409,'Already connected or waiting for a reply.');
      if(!get('SELECT requests FROM players WHERE id=?',other).requests)
        reject(403,'This player is not accepting requests.');
      for(const player of [id,other]){
        if(get('SELECT count(*) AS n FROM friends WHERE sender=? OR recipient=?',player,player).n>=100)
          reject(409,'Friend list full. Pending requests count toward the limit of 100.');
      }
      run('INSERT INTO friends(sender,recipient,notice) VALUES(?,?,hex(randomblob(16)))',id,other);
    }else if(data.action==='accept'){
      if(link?.recipient!==id || link.accepted)reject(403,'No incoming request.');
      run('UPDATE friends SET accepted=1 WHERE sender=? AND recipient=?',other,id);
    }else if(data.action==='remove'){
      run('DELETE FROM invites WHERE '+where,...pair);
      run('DELETE FROM friends WHERE '+where,...pair);
    }else if(data.action==='invite'){
      if(!link?.accepted)reject(403,'Only friends can receive invites.');
      if(typeof data.code!=='string'||!/^[A-HJ-NP-Z2-9]{10}$/.test(data.code))reject(400,'Choose a private room.');
      const raw=get(`SELECT body FROM snapshots WHERE key GLOB ? ORDER BY length(key) DESC,key DESC LIMIT 1`,data.code+'/*');
      const room=raw && JSON.parse(raw.body);
      if(!room || !activeGames.has(room.game) || room.closed || room.random || room.expires<=Date.now() ||
          !room.players.some(k=>k && room.accounts?.[k]===id) ||
          room.players.filter(Boolean).length===(room.party?.size??2))reject(409,'Create a private room with an open seat first.');
      if(get('SELECT count(*) AS n FROM invites WHERE recipient=? AND expires>?',other,Date.now()).n>=50)
        reject(409,'This player has too many open invitations.');
      run('INSERT OR IGNORE INTO invites VALUES(?,?,?,?,?)',id,other,data.code,room.game,Math.min(room.expires,Date.now()+15*60000));
    }else reject(400,'Unknown player action.');
  }
  const googleLink=id=>get('SELECT subject,google_only FROM google_links WHERE player=?',id);
  async function checkPassword(req,session,password){
    const row=get('SELECT salt,verifier FROM players WHERE id=?',session.id);
    if(googleLink(session.id)?.google_only || !timingSafeEqual(await verify(password,row.salt),row.verifier) ||
       identify(req)?.hash!==session.hash)reject(403,'Check your password.');
  }
  async function api(req){
    try{
      if(req.method!=='POST' || req.headers.get('origin')!==new URL(req.url).origin ||
          req.headers.get('content-type')!=='application/json')return reply({error:'Use this server’s player menu.'},403);
      if(Number(req.headers.get('content-length'))>8192)return reply({error:'Request too large.'},413);
      let size=0,parts=[];
      for await(const part of req.body||[]){
        size+=part.length;
        if(size>8192)return reply({error:'Request too large.'},413);
        parts.push(part);
      }
      let data;
      try{data=JSON.parse(Buffer.concat(parts).toString());}catch{}
      if(!data||typeof data.action!=='string')reject(400,'Invalid request.');
      const {action,name,password,avatar,weekly}=data;
      const session=identify(req);
      let id=session?.id;
      const cookie=(token='')=>cookieName(req)+'='+token+'; HttpOnly; '+(secure(req)?'Secure; Path=/':'Path=/api')+'; SameSite=Strict; Max-Age='+(token?604800:0);
      function signIn(player){
        const token=random();
        run('INSERT INTO sessions VALUES(?,?,?)',digest(token),player,Date.now()+7*day);
        return reply(snapshot(player,weekly,{id:player,hash:digest(token)}),200,cookie(token));
      }
      if(action.startsWith('cloud')){
        if(!drive||!secure(req)||!session)reject(403,'Sign in with a linked player.');
        const subject=googleLink(id)?.subject;
        const valid=()=>identify(req)?.hash===session.hash && googleLink(id)?.subject===subject;
        return reply(await drive.run(session,subject,data,valid));
      }
      if(action.startsWith('google')){
        const {purpose,credential,ticket}=data;
        if(!secure(req))reject(403,'Use a secure connection.');
        if(action==='googleUnlink'){
          if(!session)reject(401,'Sign in first.');
          await checkPassword(req,session,password);
          if(!googleLink(id))reject(409,'No Google account linked.');
          drive?.forget(id);
          run('DELETE FROM google_links WHERE player=?',id);
          run('DELETE FROM sessions WHERE player=? AND hash<>?',id,session.hash);
          return reply(snapshot(id,weekly,session));
        }
        if(!google)reject(503,'Google sign-in is unavailable.');
        if(action==='googleStart'||action==='googleFinish'){
          if(!['login','link','delete'].includes(purpose))reject(400,'Choose a sign-in action.');
          if(purpose==='login' && id)reject(409,'Sign out first.');
          if(purpose!=='login' && !id)reject(401,'Sign in again.');
          if(purpose==='link' && googleLink(id))reject(409,'Google is already linked.');
          if(purpose==='delete' && !googleLink(id)?.google_only)reject(403,'Use your password to delete this account.');
          if(action==='googleStart'){
            if(purpose==='link')await checkPassword(req,session,password);
            const challenge=google.start(req,purpose,session?.hash);
            return reply(challenge.config,200,challenge.cookie);
          }
          const subject=await google.authenticate(req,purpose,session?.hash,credential);
          if(session && identify(req)?.hash!==session.hash)reject(401,'Sign in again.');
          const owner=get('SELECT player FROM google_links WHERE subject=?',subject)?.player;
          if(purpose==='link'){
            if(owner || googleLink(id))reject(409,'That Google account or player is already linked.');
            run('INSERT INTO google_links VALUES(?,?,0)',subject,id);
            return reply(snapshot(id,weekly,session));
          }
          if(purpose==='delete'){
            if(owner!==id)reject(403,'Choose the Google account linked to this player.');
            return reply({next:'googleDelete',ticket:google.defer(req,'googleDelete',session.hash,subject)});
          }
          if(owner)return signIn(owner);
          return reply({next:'googleRegister',ticket:google.defer(req,'googleRegister',undefined,subject)});
        }
        if(action==='googleRegister'){
          if(id)reject(409,'Sign out first.');
          if(!validName(name)||!validAvatar(avatar))reject(400,'Choose a monkey and a nickname of 3–18 letters, digits or underscores starting with a letter.');
          if(get('SELECT id FROM players WHERE name=?',name))return reply({field:'name',error:'That name is taken. Choose another nickname.'},409);
          const subject=google.confirm(req,action,undefined,ticket);
          if(get('SELECT player FROM google_links WHERE subject=?',subject))reject(409,'Already linked. Sign in again.');
          db.exec('BEGIN IMMEDIATE');
          try{
            // The original schema requires a verifier. This random placeholder
            // cannot be used for password login, including on an older release.
            id=run('INSERT INTO players(name,salt,verifier,avatar) VALUES(?,?,?,?)',
              name,random(),randomBytes(64),avatar).lastInsertRowid;
            run('INSERT INTO google_links VALUES(?,?,1)',subject,id);
            const result=signIn(id);
            db.exec('COMMIT');
            return result;
          }catch(error){db.exec('ROLLBACK');throw error;}
        }
        if(action==='googleDelete'){
          if(!session)reject(401,'Sign in again.');
          const subject=google.confirm(req,action,session.hash,ticket);
          const link=googleLink(id);
          if(!link?.google_only || link.subject!==subject)reject(403,'Check the linked account.');
          drive?.forget(id);
          run('DELETE FROM players WHERE id=?',id);
          return reply(snapshot(null,weekly),200,cookie());
        }
        reject(400,'Unknown sign-in action.');
      }
      if(action==='inbox'){
        if(!id)reject(401,'Sign in again to continue.');
        return reply({name:get('SELECT name FROM players WHERE id=?',id).name,...social(id)});
      }
      if(action==='session' && !id)return reply(google?{board:[],googleEnabled:true}:{board:[]});
      if(action==='view' || action==='session')return reply(snapshot(id,weekly,session));
      if(action==='register'||action==='login'){
        if(id)reject(409,'Sign out first.');
        if(!validName(name))reject(400,'Start with a letter. Use 3–18 letters, digits or underscores.');
        const existing=get('SELECT * FROM players WHERE name=?',name);
        const salt=action==='login'&&existing?existing.salt:random();
        const key=await verify(password,salt);
        if(action==='register'){
          if(!validAvatar(avatar))reject(400,'Choose a monkey.');
          const result=run('INSERT OR IGNORE INTO players(name,salt,verifier,avatar) VALUES(?,?,?,?)',name,salt,key,avatar);
          if(!result.changes)reject(409,'That name is taken.');
          id=result.lastInsertRowid;
        }else{
          if(!existing || googleLink(existing.id)?.google_only || !timingSafeEqual(key,existing.verifier) || !get('SELECT id FROM players WHERE id=?',existing.id))
            reject(401,'Check your name and password.');
          id=existing.id;
        }
        return signIn(id);
      }
      if(!id)reject(401,'Sign in again to continue.');
      if(action==='logout'||action==='delete'){
        if(action==='delete'){
          await checkPassword(req,session,password);
          drive?.forget(id);
          run('DELETE FROM players WHERE id=?',id);
        }else {drive?.remove(session.hash);run('DELETE FROM sessions WHERE hash=?',session.hash);}
        return reply(snapshot(null,weekly),200,cookie());
      }
      if(action==='profile'){
        if(!validAvatar(avatar)||typeof data.listed!=='boolean')reject(400,'Check your profile settings.');
        if(data.requests!==undefined && typeof data.requests!=='boolean')reject(400,'Check your friend settings.');
        run('UPDATE players SET avatar=?,listed=?,requests=coalesce(?,requests) WHERE id=?',
          avatar,Number(data.listed),data.requests===undefined?null:Number(data.requests),id);
      }else relationship(id,data);
      return reply(snapshot(id,weekly,session));
    }catch(error){
      if(error.status)return reply({error:error.message},error.status);
      console.error('Player storage unavailable',error.code||error.name);
      return reply({error:'Player menu unavailable. Try again.'},503);
    }
  }
  return {identify,record,api,cleanup};
}
