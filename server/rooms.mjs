import {names,setColour,partyGames,newParty,advanceParty,partyView,withdraw} from '../site/classics/party.js';
import {games,sides,position,playTurn} from '../site/classics/strategy.js';
import {newPuzzle,playPuzzle} from './duels.mjs';
import {append,latest,lifetime,conditionalWrite} from './snapshots.mjs';
import {createHash, randomBytes, randomInt} from 'node:crypto';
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

// Never accept a board, winner, seat or unvalidated chat text from the browser.
function play(room, move) {
  if (room.party) {
    if (!advanceParty(room.party,move,randomInt)) return false;
    room.done=room.party.winner!==null;
    room.moves.push(null); // Only the action count is public. Never echo hand data.
    return true;
  }
  if (room.strategy) {
    if (!playTurn(room.strategy,move)) return false;
    room.done=room.strategy.winner!==null;
  } else if (room.game === 'chess') {
    if (typeof move !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)) return false;
    const game = new Chess();
    for (const str of [...room.moves,move]) {
      let result;
      try { result=game.move({from:str.slice(0,2),to:str.slice(2,4),promotion:str[4]}); }
      catch { return false; }
      if (result.promotion !== str[4]) return false;
    }
    room.done = game.isGameOver();
    if(room.done && room.accounts)room.winner=game.isCheckmate()?room.moves.length%2:-1;
  } else {
    if (!Number.isInteger(move) || move<0 || move>6) return false;
    const game = new Four();
    for (const col of room.moves) game.playMove(col);
    const {status}=game.playMove(move);
    if (status==='invalid') return false;
    room.done = status==='win' || status==='draw';
    if(room.done && room.accounts)room.winner=status==='win'?room.moves.length%2:-1;
  }
  room.moves.push(move);
  return true;
}

const capacity=room=>room.party?.size??2;
const occupied=room=>room.players.filter(Boolean).length;
const full=room=>occupied(room)===capacity(room);
function unavailable(room,colour) {
  if (colour===undefined) return null;
  if (!room.party) {
    if (!room.players[colour] || room.openSide) return null;
    const labels=sides[room.game];
    return fail(409,labels[colour]+' is taken. Choose '+labels[1-colour]+' or Any.');
  }
  // Rooms created before colour selection used the default seat order.
  room.party.colours??=[0,1,2,3];
  const taken=room.players.flatMap((key,i)=>key?[room.party.colours[i]]:[]);
  if (!taken.includes(colour)) return null;
  const free=names.filter((_,i)=>!taken.includes(i));
  return fail(409,names[colour]+' is taken. Choose another colour from '+free.join(', ')+'.');
}
// Associate only server-identified accounts. Keep them out of public views.
function assign(room,key,account){
  if(account){
    room.accounts??={};
    room.accounts[key]=account;
  }
}
function reserve(room,key,colour,account) {
  assign(room,key,account);
  // An uncommitted host can yield the opening side to the joining player.
  if (room.openSide && colour===0) room.players.unshift(null);
  delete room.openSide;
  const gap=room.players.indexOf(null);
  const seat=gap<0?room.players.length:gap;
  if (room.party && colour!==undefined) setColour(room.party.colours,seat,colour);
  room.players[seat]=key;
  return seat;
}
function startRound(game,round=1,size=2) {
  return {round,moves:[],done:false,resigned:null,offer:null,puzzle:newPuzzle(game),strategy:position(game),party:newParty(game,size,randomInt),votes:[]};
}
function newRoom(game,key,random=false,size=2,colour,account) {
  const room={game,expires:Date.now()+lifetime,players:[],messages:[],closed:false,
    random,searchUntil:random?Date.now()+60000:null,text:Array(size).fill(false),...startRound(game,1,size)};
  assign(room,key,account);
  if (room.party) reserve(room,key,colour);
  else {
    // The seat determines the pieces, score and opening order in fixed-side games.
    room.players=colour===1?[null,key]:[key];
    room.openSide=colour===undefined;
  }
  return room;
}

async function view(store,code,room,seat,revision,data) {
  const {moves,done,closed,messages,random,searchUntil,puzzle,round=1,offer,resigned,text=[false,false]}=room;
  const joined=full(room);
  const state={code,seat,revision,joined,moves,done,closed,messages,random,round,offer,resigned,
    opted:text[seat],typingEnabled:text.every(Boolean),expires:room.expires};
  if (room.party) {
    state.taken=occupied(room);
    state.capacity=capacity(room);
    state.votes=room.votes;
    if (joined) state.party=partyView(room.party,seat);
    else if (room.party.colours) state.colour=room.party.colours[seat];
  }
  if (room.strategy) state.strategy=room.strategy;
  if (random && !joined) state.searchUntil=searchUntil;
  if (puzzle) {
    const {cells,scores,winner}=puzzle;
    state.puzzle={cells,scores,winner};
  }
  // An optional heartbeat avoids extra writes on every read or move. Never
  // expose a seat credential, queue position, private solution or mine layout.
  if (joined && !closed && data.pulse===true) {
    const prefix='live/'+code+'/';
    const now=Date.now();
    const presence=await Promise.all(room.players.map((key,i)=>i===seat
      ? store.setJSON(prefix+key,{seen:now,expires:room.expires})
      : store.get(prefix+key,{type:'json'})));
    if (room.party) state.online=presence.map((p,i)=>i===seat||!!p&&now-p.seen<45000);
    else {
      const peer=presence[1-seat];
      state.peer=peer ? (now-peer.seen<45000?'online':'away') : 'joining';
    }
  }
  return reply(state);
}

function seatConflict(room,account,colour){
  if(account && room.players.some(k=>room.accounts?.[k]===account))
    return fail(409,'This account already has a seat.');
  return unavailable(room,colour);
}
function wrongAccount(room,key,account){
  return room.accounts?.[key] && room.accounts[key]!==account;
}

// Joining and cancelling compete for the same immutable room revision.
async function findMatch(store,data,key,account) {
  const size=data.capacity??2;
  const slot='queue/'+data.game+(size>2?'-'+size:'');
  for (let attempt=0;attempt<6;attempt++) {
    const old=await store.getWithMetadata(slot,{type:'json'});
    if (old?.data.expires>Date.now()) {
      const code=old.data.code;
      const entry=await latest(store,code,0);
      if (entry?.room.random && entry.room.game===data.game && !entry.room.closed &&
          capacity(entry.room)===size && !full(entry.room) && entry.room.searchUntil>Date.now()) {
        const {room,revision}=entry;
        if(wrongAccount(room,key,account))return fail(409,'Sign back in to use this seat.');
        const existing=room.players.indexOf(key);
        if (existing!==-1) return view(store,code,room,existing,revision,data);
        const conflict=seatConflict(room,account,data.colour);
        if (conflict) return conflict;
        const seat=reserve(room,key,data.colour,account);
        if (await append(store,code,revision+1,room))
          return view(store,code,room,seat,revision+1,data);
        continue;
      }
    }
    const code=roomCode(), room=newRoom(data.game,key,true,size,data.colour,account);
    if (!await append(store,code,0,room)) continue;
    const result=await conditionalWrite(store,slot,{code,expires:room.searchUntil},
      old?{onlyIfMatch:old.etag}:{onlyIfNew:true});
    if (result.modified) return view(store,code,room,room.players.indexOf(key),0,data);
    await store.delete(code+'/0'); // This ticket never entered the queue.
  }
  return fail(409,'Matchmaking is busy. Try again.');
}

function plainMessage(value) {
  if (typeof value!=='string') return null;
  const text=value.normalize('NFKC').trim();
  if (!text || text.length>120 || /[\p{Cc}\p{Cf}<>@]|https?:|www\.|\b[\w-]+\.[a-z]{2,}\b/iu.test(text) ||
      text.replace(/\D/g,'').length>=7) return null;
  return text.replace(/\s+/g,' ');
}

async function run(store,data,account) {
  const {action,game,token,code}=data;
  if (!['chess','four-in-a-row','sudoku','minesweeper',...games,...partyGames].includes(game) || typeof token!=='string' || !/^[a-f0-9]{48}$/.test(token))
    return fail(400,'Invalid player or game.');
  if (['create','find'].includes(action) && data.capacity!==undefined &&
      !(partyGames.includes(game)?[2,3,4]:[2]).includes(data.capacity))
    return fail(400,'Choose a supported player count.');
  if (data.colour!==undefined && !(partyGames.includes(game)?[0,1,2,3]:[0,1]).includes(data.colour))
    return fail(400,'Choose a valid player colour.');
  const key=digest(token);
  if (action==='find') return findMatch(store,data,key,account);
  if (action==='create') {
    const id=roomCode();
    const room=newRoom(game,key,false,data.capacity,data.colour,account);
    if (!await append(store,id,0,room)) return fail(409,'Try creating a new room.');
    return view(store,id,room,room.players.indexOf(key),0,data);
  }
  if (typeof code!=='string'||!/^[A-HJ-NP-Z2-9]{10}$/.test(code)) return fail(400,'Check the 10-character code.');
  let hint=data.revision;
  for (let attempt=0; attempt<4; attempt++) {
    const entry=await latest(store,code,hint);
    if (!entry || entry.room.game!==game || entry.room.expires<=Date.now())
      return fail(404,'Room not found. Check the game and code, or create a new room.');
    const {room,revision}=entry;
    room.round??=1;
    room.text??=[false,false];
    const joined=full(room);
    if(wrongAccount(room,key,account))return fail(409,'Sign back in to use this seat.');
    let seat=room.players.indexOf(key);
    if (seat===-1) {
      if (action!=='join') return fail(403,'This seat is unavailable.');
      if (room.random || room.closed || joined) return fail(409,'Room full or closed. Ask for a new invitation.');
      const conflict=seatConflict(room,account,data.colour);
      if (conflict) return conflict;
      seat=reserve(room,key,data.colour,account);
    } else if (room.random && !joined && room.searchUntil<=Date.now()) {
      return fail(404,'No opponent found this time. Search again or invite a friend.');
    } else if (action==='sync' || action==='join') {
      return view(store,code,room,seat,revision,data);
    } else if (action==='report') {
      const message=room.messages.find(m=>m.id && m.id===data.id && m.seat!==seat);
      if (!message || !['Spam','Harassment','Unsafe content'].includes(data.reason))
        return fail(400,'Choose a recent opponent message and a reason.');
      const report={game,reason:data.reason,message,reported:room.players[message.seat],time:Date.now(),expires:Date.now()+7*86400000};
      await conditionalWrite(store,'reports/'+code+'/'+message.id,report,{onlyIfNew:true});
      return reply({reported:true});
    } else if (room.closed) {
      return view(store,code,room,seat,revision,data);
    } else if ((data.round??1)!==room.round) {
      return fail(409,'A new round has started.');
    } else if (action==='leave' && !joined && room.party && occupied(room)>1) {
      if(room.accounts)delete room.accounts[key];
      room.players[seat]=null;
      if (await append(store,code,revision+1,room)) return reply({left:true});
      hint=revision+1;
      continue;
    } else if (room.party && joined && !room.done && ['leave','resign'].includes(action)) {
      if (!withdraw(room.party,seat,randomInt))
        return action==='leave'?reply({left:true}):fail(409,'You already left this round.');
      room.text[seat]=false;
      room.done=room.party.winner!==null;
      room.moves.push(null);
    } else if (action==='leave') {
      room.closed=true;
    } else if (room.party?.out.includes(seat)) {
      return fail(409,'You are watching this round.');
    } else if (action==='move') {
      if (room.done || !joined || seat!==(room.party?.turn??room.strategy?.turn??room.moves.length%2) || data.ply!==room.moves.length)
        return fail(409,'The turn has changed.');
      if (!(room.puzzle?playPuzzle(room,data.move):play(room,data.move))) return fail(422,'Choose a legal move.');
    } else if (action==='resign' && joined && !room.done) {
      room.resigned=seat;
      room.done=true;
    } else if (action==='rematch' && joined && room.done) {
      if (room.party) {
        if (room.party.out.length) return fail(409,'Create a new room to play again.');
        if (room.votes.includes(seat)) return view(store,code,room,seat,revision,data);
        room.votes.push(seat);
        if (room.votes.length===capacity(room)) {
          room.players.push(room.players.shift());
          room.text.push(room.text.shift());
          room.messages=[];
          seat=room.players.indexOf(key);
          const nextRound=startRound(game,room.round+1,capacity(room));
          if (room.party.colours) {
            const order=room.party.colours.slice();
            const first=order.shift();
            order.splice(capacity(room)-1,0,first);
            nextRound.party.colours=order;
          }
          Object.assign(room,nextRound);
        }
      } else if (room.offer===seat) return view(store,code,room,seat,revision,data);
      else if (room.offer==null) room.offer=seat;
      else {
        delete room.winner;
        room.players.reverse();
        room.text.reverse();
        room.messages=[];
        seat=1-seat;
        Object.assign(room,startRound(game,room.round+1));
      }
    } else if (action==='consent' && joined && typeof data.enabled==='boolean') {
      if (room.party?.out.length) return fail(409,'Text chat is off after a player leaves.');
      room.text[seat]=data.enabled;
    } else if (action==='chat' && joined) {
      let text;
      if (data.text!==undefined) {
        if (!room.text.every(Boolean)) return fail(403,'Everyone must allow text chat.');
        text=plainMessage(data.text);
        if (!text) return fail(400,'Use up to 120 characters, without links or contact details.');
      } else {
        if (!Number.isInteger(data.index) || !chat[data.index]) return fail(400,'Choose a quick message.');
        text=chat[data.index];
      }
      const now=Date.now();
      if (room.messages.some(m=>m.seat===seat && now-m.time<2000)) return fail(429,'Wait a moment between messages.');
      room.messages.push({id:revision+1,seat,text,time:now});
      room.messages=room.messages.slice(-8);
    } else return fail(400,'Invalid room action.');
    if (await append(store,code,revision+1,room)) return view(store,code,room,seat,revision+1,data);
    hint=revision+1;
  }
  return fail(409,'Room busy. Try again.');
}

export async function handleRoom(request, openStore, account) {
  if (request.method!=='POST') return fail(405,'Use POST.');
  if (request.headers.get('content-type')?.split(';')[0]!=='application/json') return fail(415,'Use JSON.');
  const origin=request.headers.get('origin');
  if (origin && origin!==new URL(request.url).origin) return fail(403,'Open PlayingMonkey to play.');
  if (Number(request.headers.get('content-length'))>1024) return fail(413,'Message too large.');
  let data;
  try {
    const body=await request.text();
    if (body.length>1024) return fail(413,'Message too large.');
    data=JSON.parse(body);
  } catch { return fail(400,'Invalid message.'); }
  if (!data || typeof data!=='object') return fail(400,'Invalid message.');
  try { return await run(openStore(),data,account); }
  catch (err) {
    console.error('Room storage unavailable',err.code || err.name);
    return fail(503,'Online play is temporarily unavailable.');
  }
}
