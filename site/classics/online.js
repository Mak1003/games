import {jungleChat} from './jungle.js';
import {replay} from './effects.js';
import {names} from './party.js';
import {sides} from './strategy.js';
// One seat per browser tab. Invitations never contain the player's seat key.
export function rooms({restart,colourPreference,apply,finish,toast}) {
  const el=id=>document.getElementById(id);
  const jungle=jungleChat(el('jungle'));
  const draft=el('chatText'), composer=el('sendText');
  const game=el('table').dataset.title;
  let colors=sides[game]??names;
  const key=code=>'pixelrush-seat:'+game+':'+code;
  const normalize=s=>s.trim().toUpperCase().replace(/[ -]/g,'');
  const valid=code=>/^[A-HJ-NP-Z2-9]{10}$/.test(code);
  const activeKey='pixelrush-active-room:'+game;
  const linkCode=new URLSearchParams(location.hash.slice(1)).get('room');
  // An explicit invitation always wins. Only look for seats in this tab and game.
  const initial=normalize(linkCode??previousRoom());
  let restoring=valid(initial) && !!saved(initial);
  const codeInput=el('roomCode'), note=el('roomNote');
  let activity=Date.now(), pulseAt=0, peer='';
  let pendingRead;
  let active=false, room=null, token, timer, sending=false, polling=false;
  let generation=0, offline=false, failures=0, lastChat, confirmation, confirmTimer, muted=false, reportId;
  const turn=()=>room?.joined && !room.done && !room.closed && (room.party?.turn??room.strategy?.turn??room.moves.length%2)===room.seat;
  const canMove=()=>turn() && !offline && !sending;
  const invite=()=>location.origin+location.pathname+'#room='+room.code;
  const opponent=()=>room.random?'Opponent':'Friend';
  function saved(code) {
    try { return sessionStorage.getItem(key(code)); } catch { return null; }
  }
  function previousRoom() {
    try {
      const code=sessionStorage.getItem(activeKey);
      if (code!==null) return valid(code) && saved(code)?code:'';
      // Tabs opened before this update only have per-room keys. Never guess
      // between multiple seats or use a saved token to join an empty seat.
      const prefix=key('');
      const seats=Object.keys(sessionStorage).filter(k=>k.startsWith(prefix))
        .map(k=>k.slice(prefix.length)).filter(valid);
      return seats.length===1?seats[0]:'';
    } catch { return ''; }
  }
  function forget(code) {
    try {
      if (sessionStorage.getItem(activeKey)===code || sessionStorage.getItem(activeKey)===null)
        sessionStorage.setItem(activeKey,'');
      sessionStorage.removeItem(key(code));
      sessionStorage.removeItem(key(code)+':mute');
    } catch {}
  }
  function cancelConfirm() {
    clearTimeout(confirmTimer);
    confirmation=null;
  }
  function cancelReport() {
    reportId=null;
    el('reportForm').hidden=true;
    el('reportPreview').textContent='';
  }
  function updateDraft() {
    el('chatCount').textContent=draft.value.length+' / '+draft.maxLength;
    el('chatCount').classList.toggle('limit',draft.value.length===draft.maxLength);
    composer.querySelector('button').disabled=!draft.value.trim();
  }
  function clearDraft() {
    draft.value='';
    updateDraft();
  }
  function resetChat() {
    cancelReport();
    el('messages').replaceChildren();
    clearDraft();
    jungle.reset();
    el('chat').querySelector('details').open=false;
    lastChat=null;
  }
  function setActive(value) {
    generation++;
    pendingRead?.abort();
    clearTimeout(timer);
    cancelConfirm();
    if (!value && restoring) {
      restoring=false;
      try { sessionStorage.setItem(activeKey,''); } catch {}
    }
    active=value;
    sending=polling=offline=muted=false;
    room=null;
    failures=pulseAt=0;
    peer='';
    note.textContent='';
    el('onlinePanel').hidden=!active;
    el('table').classList.toggle('online',active);
    el('table').classList.toggle('waiting',active);
    el('lobby').hidden=false;
    el('match').hidden=true;
    el('inviteUrl').hidden=true;
    resetChat();
    busy(false);
    if (!value && location.hash.startsWith('#room=')) history.replaceState(null,'',location.pathname);
  }
  function busy(value) {
    for (const b of el('lobby').querySelectorAll('button')) b.disabled=value;
    el('onlinePanel').setAttribute('aria-busy',value);
  }
  function toggleMute(value) {
    muted=value;
    try { sessionStorage.setItem(key(room.code)+':mute',String(value)); } catch {}
    cancelReport();
    lastChat=null;
    render();
  }
  function chat() {
    const {messages,seat,opted,typingEnabled}=room;
    const list=el('messages'), details=el('chat').querySelector('details');
    el('muteChat').textContent=muted?'Unmute':'Mute';
    el('muteChat').setAttribute('aria-pressed',muted);
    const out=room.party?.out||[];
    details.hidden=muted || room.closed || out.includes(seat);
    el('enableText').hidden=details.hidden || out.length>0;
    el('enableText').textContent=opted?'Turn text off':'Allow text chat';
    composer.hidden=muted || room.closed || !typingEnabled;
    el('chatHint').textContent=muted?'Incoming messages hidden.':room.closed?'Room closed. You can still report a message.':out.length?'Text chat is off after a player leaves.':typingEnabled?
      'Keep contact details private.':room.party?'Everyone must allow text chat.':opted?'Waiting for the other player to allow text.':'Both players must allow text chat.';
    const latest=messages.at(-1);
    const stamp=latest?.id??latest?.time??0;
    if (stamp===lastChat) return;
    // Restoring an existing log (including unmute) is not a new message.
    if (muted || room.closed) jungle.reset();
    else if (latest && lastChat!=null) jungle.run();
    lastChat=stamp;
    list.replaceChildren();
    if (muted) return;
    for (const m of messages) {
      const line=document.createElement('div'), text=document.createElement('span');
      const own=m.seat===seat;
      if (own) line.className='mine';
      text.textContent=(own?'You':room.party?colors[m.seat]:opponent())+' · '+m.text;
      line.append(text);
      if (!own && m.id) {
        const report=document.createElement('button');
        report.textContent='Report';
        report.onclick=()=>{
          reportId=m.id;
          el('reportPreview').textContent='Report “'+m.text+'” to the site operator?';
          el('reportForm').hidden=false;
          el('reportReason').focus();
        };
        line.append(report);
      }
      list.append(line);
    }
    list.scrollTop=list.scrollHeight;
  }
  function render() {
    if (!room) return;
    const {joined,seat,closed,done,round,offer,random}=room;
    el('table').classList.toggle('waiting',!joined && !closed);
    const searching=random && !joined && !closed;
    const status=offline?'Reconnecting…':closed?'Room closed':done?'Game over':
      searching?'Finding opponent…':!joined?'Waiting for friend':turn()?'Your turn':opponent()+'’s turn';
    el('connection').textContent=searching?status:colors[seat]+' · '+status;
    el('connection').classList.toggle('live',!offline && !closed && joined);
    el('invite').hidden=joined || closed || random;
    el('searching').hidden=!searching;
    el('matchInfo').hidden=!joined || closed;
    el('chat').hidden=!joined || (closed && !room.messages.length);
    el('round').textContent='Round '+round;
    el('peer').textContent=opponent()+' · '+(offline?'Unknown':peer==='online'?'Online':peer==='away'?'Away':'Connecting');
    el('peer').classList.toggle('present',peer==='online' && !offline);
    el('codeText').textContent=room.code;
    el('rematch').hidden=!done || closed;
    el('rematch').disabled=offer===seat || offline;
    el('rematch').textContent=offer===seat?'Rematch requested':offer!=null?'Accept rematch':'Rematch';
    el('resign').hidden=!joined || done || closed;
    el('resign').disabled=offline;
    el('resign').textContent=confirmation==='resign'?'Confirm resign?':'Resign';
    el('leaveRoom').textContent=closed?'Back to lobby':offline?(confirmation==='leave'?'Leave this tab?':'Leave room'):searching?'Cancel search':done?'Back to lobby':
      confirmation==='leave'?'End room for both?':'Leave room';
    if (room.capacity) {
      if (!joined && !closed && !offline)
        el('connection').textContent=(room.colour!=null?names[room.colour]+' · ':'')+(searching?'Searching':'Waiting')+' · '+room.taken+' / '+room.capacity+' players';
      if (room.party) {
        const {out,turn:current}=room.party;
        const votes=room.votes;
        if (!offline && !closed && !done)
          el('connection').textContent='You’re '+colors[seat]+' · '+(out.includes(seat)?'Watching':turn()?'Your turn':colors[current]+' to play');
        const count=room.online?.filter((live,i)=>live&&!out.includes(i)).length;
        el('peer').textContent=offline?'Reconnecting…':count===undefined?'Connecting…':count+' online';
        el('peer').classList.toggle('present',!offline && count>1);
        el('rematch').hidden=!done || closed || out.length>0;
        el('rematch').disabled=votes.includes(seat)||offline;
        el('rematch').textContent=votes.length?'Rematch · '+votes.length+' / '+room.capacity:'Rematch';
        el('resign').hidden=done||closed||out.includes(seat);
      }
      if (confirmation==='leave') el('leaveRoom').textContent='Confirm leave?';
    }
    if (joined) chat();
    if (room.resigned!=null) finish(colors[1-room.resigned]+' wins',colors[room.resigned]+' resigned');
    else if (closed && !done) finish('Room closed','Return to the lobby to play again.');
  }
  function accept(data) {
    const first=!room, newRound=first || data.round!==room.round;
    const count=newRound?0:room.moves.length;
    if (newRound || room.joined!==data.joined || room.done!==data.done || data.moves.length>count) {
      cancelConfirm();
      activity=Date.now();
    }
    const started=data.party && !room?.joined;
    const switched=room && data.seat!==room.seat;
    if (data.online) pulseAt=Date.now();
    else if (data.capacity && !newRound) data.online=room.online;
    room=data;
    if(room.party?.colours)colors=room.party.colours.map(i=>names[i]);
    if (data.peer) { peer=data.peer; pulseAt=peer==='joining'?0:Date.now(); }
    if (first) {
      restoring=false;
      try {
        sessionStorage.setItem(key(room.code),token);
        sessionStorage.setItem(activeKey,room.code);
        muted=sessionStorage.getItem(key(room.code)+':mute')==='true';
      } catch { toast('Keep this page open. Tab storage is unavailable.'); }
      history.replaceState(null,'',invite());
      el('lobby').hidden=true;
      el('match').hidden=false;
    }
    if (newRound || started || switched) {
      resetChat();
      restart();
      if (!first && newRound) toast('New round · You play '+colors[room.seat]);
    }
    if (room.moves.length>count && !started) {
      // Restore history without firing a whole match's worth of effects.
      const update=()=>{
        if (room.puzzle || room.strategy || room.party) apply(room.moves.at(-1));
        else for (const move of room.moves.slice(count)) apply(move);
      };
      if (first || room.moves.length-count>1) replay(update);
      else update();
    }
    offline=false;
    failures=0;
    render();
  }
  function disconnected() {
    clearTimeout(timer);
    pendingRead?.abort();
    if (room?.closed || !(room || restoring)) return;
    offline=true;
    if (room) render();
    note.textContent='You’re offline. Keep this tab open to reconnect automatically.';
  }
  function schedule() {
    clearTimeout(timer);
    if (!navigator.onLine) return disconnected();
    if (document.hidden) return;
    if (restoring) {
      timer=setTimeout(resume,Math.min(15000,1000*2**failures));
      return;
    }
    if (!room || room.closed) return;
    const idle=Date.now()-activity;
    if (idle>300000 || (room.done && idle>60000)) {
      el('connection').textContent='Paused · Tap to reconnect';
      el('connection').classList.remove('live');
      el('peer').textContent='';
      return;
    }
    const wait=offline?Math.min(20000,1200*2**failures):idle>90000?10000:room.capacity>2?3000:!room.joined?2500:turn()?3000:1500;
    timer=setTimeout(()=>request('sync'),wait);
  }
  // Actions supersede reads. Never apply an older response to a new room.
  async function request(action,extra={}) {
    const sync=action==='sync', resumeSeat=action==='resume';
    if (sending || (sync && (polling || !room || room.closed))) return;
    if (!navigator.onLine) {
      if (room || restoring) disconnected();
      else note.textContent='You’re offline. Connect before joining a game.';
      return;
    }
    const submitted=action==='chat' && extra.text!=null ? draft.value : null;
    const ticket=++generation;
    // Supersede stale reads only. Never replay a move, message or other write
    // after a lost response. The next sync reconciles the authoritative state.
    pendingRead?.abort();
    const controller=new AbortController();
    pendingRead=sync || resumeSeat ? controller : null;
    const deadline=setTimeout(()=>controller.abort(),12000);
    clearTimeout(timer);
    polling=sync;
    sending=!sync;
    if (!sync) { activity=Date.now(); note.textContent=''; busy(true); }
    if (!room) note.textContent=resumeSeat?'Reconnecting to your match…':action==='create'?'Creating room…':'Connecting…';
    try {
      const response=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({game,token,action:resumeSeat?'sync':action,code:room?.code,revision:room?.revision,round:room?.round,
          pulse:Date.now()-pulseAt>=15000,...extra}),signal:controller.signal});
      const data=await response.json();
      if (ticket!==generation) return;
      if (!response.ok) {
        if (response.status>=500 || ((sync || resumeSeat) && response.status===429)) throw Error('Disconnected');
        if (resumeSeat) {
          restoring=false;
          if ([403,404].includes(response.status)) {
            forget(initial);
            history.replaceState(null,'',location.pathname);
            codeInput.value='';
          }
        }
        if (room && [403,404].includes(response.status) && ['sync','move','leave'].includes(action)) {
          if (room.random && !room.joined) exit();
          else {forget(room.code);room.closed=true;room.messages=[];offline=false;render();}
        }
        note.textContent=data.error;
        return;
      }
      if (action==='leave') return exit();
      if (action==='report') {
        toggleMute(true);
        note.textContent='Message reported. Incoming chat muted.';
        return;
      }
      if (!room || offline || !sync || room.round!==data.round) note.textContent='';
      if (submitted===draft.value) clearDraft();
      accept(data);
    } catch {
      if (ticket!==generation) return;
      if (resumeSeat && restoring) {
        failures++;
        note.textContent='Reconnecting to your match… Keep this tab open.';
      } else if (room) {
        offline=true;
        failures++;
        render();
        note.textContent='Connection lost. Keep this tab open to retry.';
      } else note.textContent='Couldn’t connect. Check your network and try again.';
    } finally {
      clearTimeout(deadline);
      if (pendingRead===controller) pendingRead=null;
      if (ticket===generation) {
        sending=polling=false;
        busy(restoring);
        schedule();
      }
    }
  }
  function resume() {
    if (!restoring || sending) return;
    token=saved(initial);
    if (!token) {
      restoring=false;
      busy(false);
      note.textContent='The saved seat is unavailable. Open the original tab to reconnect.';
      return;
    }
    request('resume',{code:initial});
  }
  function enter(action) {
    if (sending || room || restoring) return;
    const code=normalize(codeInput.value), join=action==='join';
    if (join && !valid(code)) {
      note.textContent='Enter the 10-character room code.';
      return;
    }
    token=(join && saved(code)) || Array.from(crypto.getRandomValues(new Uint8Array(24)),
      n=>n.toString(16).padStart(2,'0')).join('');
    if (join) try { sessionStorage.setItem(key(code),token); } catch {}
    const options=join?{code}:{capacity:Number(el('playerCount')?.value||2)};
    options.colour=colourPreference();
    request(action,options);
  }
  function exit() {
    forget(room.code);
    history.replaceState(null,'',location.pathname);
    codeInput.value='';
    setActive(true);
    restart();
  }
  function confirmAction(action) {
    if (!room || sending) return;
    const confirmed=confirmation===action;
    cancelConfirm();
    if (action==='leave' && (room.closed || (offline && confirmed))) return exit();
    if (confirmed || (!offline && action==='leave' && (room.done || (room.random&&!room.joined)))) return request(action);
    confirmation=action;
    render();
    confirmTimer=setTimeout(()=>{cancelConfirm();render();},4500);
  }
  el('leaveRoom').onclick=()=>confirmAction('leave');
  el('resign').onclick=()=>confirmAction('resign');
  el('rematch').onclick=()=>request('rematch');
  el('copyRoom').onclick=async()=>{
    const url=invite();
    try { await navigator.clipboard.writeText(url); toast('Invite link copied'); }
    catch {
      const field=el('inviteUrl');
      field.hidden=false;
      field.value=url;
      field.select();
    }
  };
  el('createRoom').onclick=()=>enter('create');
  el('findMatch').onclick=()=>enter('find');
  el('joinRoom').onsubmit=e=>{e.preventDefault();enter('join');};
  el('enableText').onclick=()=>request('consent',{enabled:!room.opted});
  el('muteChat').onclick=()=>toggleMute(!muted);
  draft.oninput=()=>{
    updateDraft();
    if (draft.value && !composer.hidden) jungle.hop();
  };
  draft.onkeydown=e=>{
    if (e.key!=='Enter' || e.shiftKey || e.isComposing || e.keyCode===229) return;
    e.preventDefault();
    if (!e.repeat && draft.value.trim()) composer.requestSubmit();
  };
  composer.onsubmit=e=>{
    e.preventDefault();
    // The server accepts a single line, including when pasting a multiline draft.
    const text=draft.value.replace(/[\r\n]+/g,' ').trim();
    if (text && room?.typingEnabled && !composer.hidden) request('chat',{text});
  };
  el('reportForm').onsubmit=e=>{
    e.preventDefault();
    request('report',{id:reportId,reason:el('reportReason').value});
  };
  el('cancelReport').onclick=cancelReport;
  ['Good luck!', 'Nice move!', 'One moment', 'Good game!', '👋', '👏', '🔥', '😅'].forEach((text,index)=>{
    const button=document.createElement('button');
    button.textContent=text;
    button.onclick=()=>{if (!offline && !muted) request('chat',{index});};
    el('reactions').append(button);
  });
  function refresh() {
    if (document.hidden) clearTimeout(timer);
    else if (restoring) resume();
    else if (room) { activity=Date.now(); pulseAt=0; request('sync'); }
  }
  function interact() {
    if (!room) return;
    if (Date.now()-activity>(room.done?60000:90000)) refresh();
    activity=Date.now();
  }
  document.addEventListener('pointerdown',interact);
  document.addEventListener('keydown',interact);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('hashchange',()=>{
    if (location.hash.startsWith('#room=')) location.reload();
  });
  window.addEventListener('offline',disconnected);
  window.addEventListener('online',refresh);
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh();});
  if(initial) {
    codeInput.value=normalize(initial);
    setActive(true);
  }
  return {
    get active(){return active;},
    get seated(){return !!room;},
    get seat(){return room?.seat;},
    get state(){return room;},
    setActive,canMove,
    move(move){if(canMove())request('move',{move,ply:room.moves.length});},
    resume
  };
}
