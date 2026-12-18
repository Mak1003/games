// One seat per browser tab. The invite contains a room code, never the seat key.
export function rooms({restart,apply,toast}) {
  const el=id=>document.getElementById(id);
  const game=el('table').dataset.title;
  const colors=game==='chess'?['White','Black']:['Gold','Coral'];
  const key=code=>'pixelrush-seat:'+game+':'+code;
  const initial=new URLSearchParams(location.hash.slice(1)).get('room')||'';
  const normalize=s=>s.trim().toUpperCase().replace(/[ -]/g,'');
  const codeInput=el('roomCode');
  const note=el('roomNote');
  let activity=Date.now();
  let active=false, room=null, token, timer, sending=false, polling=false;
  let generation=0, offline=false, failures=0, lastChat, leaveConfirm;
  const turn=()=>room?.joined && !room.done && !room.closed && room.moves.length%2===room.seat;
  const canMove=()=>turn() && !offline && !sending;
  const invite=()=>location.origin+location.pathname+'#room='+room.code;
  function saved(code) {
    try { return sessionStorage.getItem(key(code)); } catch { return null; }
  }
  function setActive(value) {
    generation++;
    clearTimeout(timer);
    clearTimeout(leaveConfirm);
    active=value;
    sending=polling=offline=false;
    room=null;
    failures=0;
    lastChat=null;
    note.textContent='';
    el('onlinePanel').hidden=!active;
    el('table').classList.toggle('online',active);
    el('lobby').hidden=false;
    el('match').hidden=true;
    el('inviteUrl').hidden=true;
    el('messages').replaceChildren();
    el('chat').querySelector('details').open=false;
    el('leaveRoom').textContent='Leave room';
    el('createRoom').disabled=false;
    el('joinRoom').querySelector('button').disabled=false;
    if (!value && location.hash.startsWith('#room=')) history.replaceState(null,'',location.pathname);
  }
  function render() {
    if (!room) return;
    const {joined,seat,closed,done,messages}=room;
    const status=offline?'Reconnecting…':closed?'Room closed':done?'Game over':
      !joined?'Waiting for friend':turn()?'Your turn':'Friend’s turn';
    el('connection').textContent=colors[seat]+' · '+status;
    el('connection').classList.toggle('live',!offline && !closed);
    el('invite').hidden=joined || closed;
    el('chat').hidden=!joined || closed;
    el('codeText').textContent=room.code;
    if (closed || done) el('leaveRoom').textContent='Back to lobby';
    const recent=messages.at(-1);
    if (recent && recent.time!==lastChat) {
      lastChat=recent.time;
      el('messages').replaceChildren(...messages.slice(-2).map(message=>{
        const line=document.createElement('div');
        line.textContent=(message.seat===seat?'You':'Friend')+' · '+message.text;
        return line;
      }));
    }
  }
  function accept(data) {
    const first=!room;
    const count=room?.moves.length||0;
    room=data;
    if (first || room.moves.length>count) activity=Date.now();
    if (first) {
      try { sessionStorage.setItem(key(room.code),token); }
      catch { toast('Keep this page open. Tab storage is unavailable.'); }
      history.replaceState(null,'',invite());
      el('lobby').hidden=true;
      el('match').hidden=false;
      restart();
    }
    for (const move of room.moves.slice(count)) apply(move);
    offline=false;
    failures=0;
    render();
  }
  function schedule() {
    clearTimeout(timer);
    if (!room || room.closed || document.hidden) return;
    const idle=Date.now()-activity;
    if (idle>300000 || (room.done && idle>60000)) {
      if (!room.done) el('connection').textContent='Paused · Tap to reconnect';
      return;
    }
    const wait=idle>90000?10000:offline?Math.min(20000,1200*2**failures):room.done?6000:!room.joined?2500:turn()?3000:1500;
    timer=setTimeout(()=>request('sync'),wait);
  }
  // An action supersedes any in-flight read. Discard late snapshots on leave.
  async function request(action,extra={}) {
    const sync=action==='sync';
    if (sending || (sync && (polling || !room || room.closed))) return;
    const ticket=++generation;
    clearTimeout(timer);
    polling=sync;
    sending=!sync;
    if (!sync) { activity=Date.now(); note.textContent=''; }
    if (!room) {
      el('createRoom').disabled=true;
      el('joinRoom').querySelector('button').disabled=true;
      note.textContent=action==='create'?'Creating room…':'Connecting…';
    }
    try {
      const response=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({game,token,action,code:room?.code,revision:room?.revision,...extra}),signal:AbortSignal.timeout(12000)});
      const data=await response.json();
      if (ticket!==generation) return;
      if (!response.ok) {
        if (response.status>=500) throw Error('Disconnected');
        if (room && [403,404].includes(response.status)) {
          room.closed=true;
          offline=false;
          render();
        }
        note.textContent=data.error;
        return;
      }
      if (action==='leave') return exit();
      if (!room || offline || action==='move') note.textContent='';
      accept(data);
    } catch {
      if (ticket!==generation) return;
      if (room) {
        offline=true;
        failures++;
        render();
        note.textContent='Checking the last move. Keep this tab open.';
      } else note.textContent='Couldn’t connect. Check your network and try again.';
    } finally {
      if (ticket===generation) {
        sending=polling=false;
        el('createRoom').disabled=false;
        el('joinRoom').querySelector('button').disabled=false;
        schedule();
      }
    }
  }
  function enter(create=false) {
    if (sending || room) return;
    const code=normalize(codeInput.value);
    if (!create && !/^[A-HJ-NP-Z2-9]{10}$/.test(code)) {
      note.textContent='Enter the 10-character room code.';
      return;
    }
    token=(!create && saved(code)) || Array.from(crypto.getRandomValues(new Uint8Array(24)),
      n=>n.toString(16).padStart(2,'0')).join('');
    // A repeated join with the same key recovers a lost response.
    if (!create) try { sessionStorage.setItem(key(code),token); } catch {}
    request(create?'create':'join',create?{}:{code});
  }
  function exit() {
    clearTimeout(leaveConfirm);
    try { sessionStorage.removeItem(key(room.code)); } catch {}
    history.replaceState(null,'',location.pathname);
    codeInput.value='';
    setActive(true);
    restart();
  }
  el('leaveRoom').onclick=()=>{
    if (!room || sending) return;
    if (room.closed || room.done) return exit();
    if (el('leaveRoom').textContent!=='End room for both?') {
      el('leaveRoom').textContent='End room for both?';
      leaveConfirm=setTimeout(()=>{if (room) render(); if(!room?.done&&!room?.closed)el('leaveRoom').textContent='Leave room';},4000);
      return;
    }
    if (offline) return exit();
    request('leave');
  };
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
  el('createRoom').onclick=()=>enter(true);
  el('joinRoom').onsubmit=e=>{e.preventDefault(); enter();};
  ['Good luck!', 'Nice move!', 'One moment', 'Good game!', '👋', '👏', '🔥', '😅'].forEach((text,index)=>{
    const button=document.createElement('button');
    button.textContent=text;
    button.onclick=()=>{if (!offline) request('chat',{index});};
    el('reactions').append(button);
  });
  function refresh() {
    if (document.hidden) clearTimeout(timer);
    else if (room) { activity=Date.now(); request('sync'); }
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
    setActive,canMove,
    move(move){if(canMove())request('move',{move,ply:room.moves.length});},
    resume(){if(initial && saved(codeInput.value))enter();}
  };
}
