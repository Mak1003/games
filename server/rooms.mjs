import {createHash, randomBytes} from 'node:crypto';
import {Chess} from '../site/vendor/chess.js/chess.js';
import Four from '../site/vendor/four-in-a-row/game.js';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const roomCode = () => Array.from(randomBytes(10), b=>alphabet[b%32]).join('');
const digest = value => createHash('sha256').update(value).digest('hex');
const chat = ['Good luck!', 'Nice move!', 'One moment', 'Good game!', '👋', '👏', '🔥', '😅'];

function reply(data, status=200) {
  return Response.json(data, {status, headers:{'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff'}});
}
const fail = (status,error)=>reply({error},status);

// Never accept a board, winner, seat or chat text from the browser.
function play(room, move) {
  if (room.game === 'chess') {
    if (typeof move !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)) return false;
    const game = new Chess();
    for (const str of [...room.moves,move]) {
      let result;
      try { result=game.move({from:str.slice(0,2),to:str.slice(2,4),promotion:str[4]}); }
      catch { return false; }
      if (result.promotion !== str[4]) return false;
    }
    room.done = game.isGameOver();
  } else {
    if (!Number.isInteger(move) || move<0 || move>6) return false;
    const game = new Four();
    for (const col of room.moves) game.playMove(col);
    const {status}=game.playMove(move);
    if (status==='invalid') return false;
    room.done = status==='win' || status==='draw';
  }
  room.moves.push(move);
  return true;
}

function view(code, room, seat) {
  const {moves,done,closed,messages}=room;
  return reply({code,seat,joined:room.players.length===2,moves,done,closed,messages});
}

async function run(db, data) {
  const {action,game,token,code}=data;
  if (!['chess','four-in-a-row'].includes(game) || typeof token!=='string' || !/^[a-f0-9]{48}$/.test(token))
    return fail(400,'Invalid player or game.');
  const key=digest(token);
  if (action==='create') {
    const id=roomCode();
    const room={game,players:[key],moves:[],messages:[],done:false,closed:false};
    await db.query('INSERT INTO pixelrush_rooms (code,state) VALUES ($1,$2)',[id,JSON.stringify(room)]);
    return view(id,room,0);
  }
  if (typeof code!=='string'||!/^[A-HJ-NP-Z2-9]{10}$/.test(code)) return fail(400,'Check the 10-character code.');
  // Optimistic version check serializes simultaneous guest claims, moves and reactions.
  for (let attempt=0; attempt<4; attempt++) {
    const {rows:[row]}=await db.query(
      'SELECT state, version FROM pixelrush_rooms WHERE code=$1 AND expires_at>now()',[code]);
    if (!row || row.state.game!==game) return fail(404,'Room not found. Check the game and code, or create a new room.');
    const room=row.state;
    let seat=room.players.indexOf(key);
    if (seat===-1) {
      if (action!=='join') return fail(403,'This seat is unavailable.');
      if (room.closed || room.players.length===2) return fail(409,'Room full or closed. Ask for a new invitation.');
      seat=1;
      room.players.push(key);
    } else if (action==='sync' || action==='join' || room.closed) {
      return view(code,room,seat);
    } else if (action==='leave') {
      room.closed=true;
    } else if (action==='move') {
      if (room.done || room.players.length!==2 || seat!==room.moves.length%2 || data.ply!==room.moves.length)
        return fail(409,'The turn has changed.');
      if (!play(room,data.move)) return fail(422,'Choose a legal move.');
    } else if (action==='chat' && room.players.length===2) {
      if (!Number.isInteger(data.index) || !chat[data.index]) return fail(400,'Choose a quick message.');
      const now=Date.now();
      if (room.messages.some(m=>m.seat===seat && now-m.time<2000)) return fail(429,'Wait a moment between messages.');
      room.messages.push({seat,text:chat[data.index],time:now});
      room.messages=room.messages.slice(-8);
    } else return fail(400,'Invalid room action.');
    const saved=await db.query(
      'UPDATE pixelrush_rooms SET state=$1, version=version+1 WHERE code=$2 AND version=$3 AND expires_at>now() RETURNING version',
      [JSON.stringify(room),code,row.version]);
    if (saved.rows.length) return view(code,room,seat);
  }
  return fail(409,'Room busy. Try again.');
}

export async function handleRoom(request, database) {
  if (request.method!=='POST') return fail(405,'Use POST.');
  if (request.headers.get('content-type')?.split(';')[0]!=='application/json') return fail(415,'Use JSON.');
  const origin=request.headers.get('origin');
  if (origin && origin!==new URL(request.url).origin) return fail(403,'Open PixelRush to play.');
  if (Number(request.headers.get('content-length'))>1024) return fail(413,'Message too large.');
  let data;
  try {
    const body=await request.text();
    if (body.length>1024) return fail(413,'Message too large.');
    data=JSON.parse(body);
  } catch { return fail(400,'Invalid message.'); }
  if (!data || typeof data!=='object') return fail(400,'Invalid message.');
  try { return await run(database(),data); }
  catch (err) {
    console.error('Room storage unavailable',err.code || err.name);
    return fail(503,'Online play is temporarily unavailable.');
  }
}
