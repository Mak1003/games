// In-page notifications only. No push permissions or service worker.
function playerNotices({profile,modal,gameName,accept}){
  const card=document.createElement('aside');
  card.id='pm-notice';
  card.hidden=true;
  card.setAttribute('aria-label','Player notification');
  card.setAttribute('aria-live','polite');
  card.setAttribute('aria-atomic','true');
  const mascot=`<svg aria-hidden="true" class="pm-swing" viewBox="0 0 104 132" fill="#7546c6" stroke="#17112a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
    <g class="pm-vine">
      <path d="M40 -14Q32 18 19 49L10 85" stroke="#123b40" stroke-width="8"/>
      <path d="M40 -14Q32 18 19 49L10 85" stroke="#81e077" stroke-width="4"/>
      <path d="M32 17Q13 18 13 3Q28 1 32 17M28 27Q47 27 49 10Q34 11 28 27" fill="#97f474"/>
      <path d="M49 97Q24 123 13 103Q7 90 19 90Q28 90 24 98" fill="none" stroke-width="9"/>
      <path d="M49 97Q24 123 13 103Q7 90 19 90Q28 90 24 98" fill="none" stroke="#ad83ff" stroke-width="4"/>
      <path d="M43 78Q27 82 22 58L14 58Q14 94 39 92"/>
      <circle cx="18" cy="55" r="7" fill="#ffca81"/>
      <path d="M38 77Q24 103 51 106Q73 105 62 77Z"/>
      <ellipse cx="50" cy="93" rx="9" ry="10" fill="#ffcc8d" stroke="none"/>
      <path d="M40 94Q24 90 27 104L34 115L42 110L38 105L45 101M56 98Q76 87 78 101L77 111L68 112L67 105L60 106"/>
      <path d="M31 113Q45 104 45 117L36 120Q32 120 31 113M67 109Q82 104 81 116H68Z" fill="#ffcc8d"/>
      <g class="pm-wave">
        <path d="M61 81Q77 80 82 66L90 69Q86 94 63 92Z"/>
        <path d="M81 70Q72 58 77 56L82 59L80 50Q84 46 87 56Q92 42 93 56Q102 48 97 61Q102 62 92 72Z" fill="#ffcf8a"/>
      </g>
      <image href="/assets/playing-monkey.svg" x="16" y="18" width="70" height="70"/>
    </g>
    <path class="pm-stars" fill="#ffe674" stroke="none" d="M80 8l3 8 8 3-8 3-3 8-3-8-8-3 8-3ZM8 26l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>
  </svg>`;
  // A native dialog makes its siblings inert. Keep the card in the active layer.
  function place(){
    const layer=modal.open?modal:document.fullscreenElement||document.body;
    if(card.parentNode!==layer)layer.append(card);
  }
  new MutationObserver(place).observe(modal,{attributes:true,attributeFilter:['open']});
  document.addEventListener('fullscreenchange',place);
  place();

  let clip,source,lastCall=-Infinity;
  function unlock(){
    if(!state.sound || !window.AudioContext)return;
    try{
      audio??=new AudioContext();
      if(audio.state==='suspended')audio.resume().catch(()=>{});
      clip??=fetch('/assets/monkey-call.mp3').then(r=>r.arrayBuffer())
        .then(bytes=>audio.decodeAudioData(bytes)).catch(()=>{clip=null;});
    }catch{} // The visual actions work even if the browser blocks audio.
  }
  for(const event of ['pointerup','keydown'])document.addEventListener(event,unlock,{passive:true});
  function quiet(){
    if(source){source.stop();source=null;}
  }
  $('#sound').addEventListener('click',()=>state.sound?unlock():quiet());
  async function call(id){
    if(!state.sound || !clip || performance.now()-lastCall<3000)return;
    const buffer=await clip;
    if(!buffer || audio?.state!=='running' || !state.sound || document.hidden || current!==id)return;
    quiet();
    source=audio.createBufferSource();
    source.buffer=buffer;
    source.connect(audio.destination);
    source.start();
    lastCall=performance.now();
  }

  const key='pm-notices-v1';
  const seen=new Set();
  // Persist only opaque event IDs. No player names, invitation links or codes.
  function readSeen(){
    try{
      const ids=JSON.parse(localStorage.getItem(key));
      if(Array.isArray(ids))for(const id of ids)seen.add(id);
    }catch{}
  }
  let items=[],current,timeout;
  function dismiss(){
    clearTimeout(timeout);
    current=null;
    card.hidden=true;
    card.replaceChildren();
    showNext();
  }
  function arm(){
    clearTimeout(timeout);
    timeout=setTimeout(()=>{
      if(!card.matches(':focus-within') && !(matchMedia('(hover:hover)').matches && card.matches(':hover')))dismiss();
      else arm();
    },12000);
  }
  function showNext(){
    if(current || document.hidden || !items.length)return;
    readSeen();
    const item=items.find(i=>!seen.has(i.notice) && (!i.code || i.expires>Date.now()));
    if(!item)return;
    current=item.notice;
    seen.add(current);
    try{localStorage.setItem(key,JSON.stringify([...seen].slice(-256)));}catch{}
    card.className=item.code?'pm-game-alert':'pm-friend-alert';
    card.innerHTML=mascot+`<div class="pm-notice-info"><strong>${item.code?'Game invitation':'Friend request'}</strong>
      <div><b></b> <span></span></div>
      ${item.code?'<a target="_blank" rel="noopener">Open invite ↗</a>':'<button type="button" class="pm-accept">Accept</button>'}
      </div><button type="button" class="pm-dismiss" aria-label="Dismiss notification">×</button>`;
    card.querySelector('b').textContent=item.name;
    card.querySelector('span').textContent=item.code?'invited you to '+gameName(item.game):'wants to be friends';
    if(item.code){
      const link=card.querySelector('a');
      link.href='/games/'+item.game+'/#room='+item.code;
      link.onclick=()=>setTimeout(()=>{if(current===item.notice)dismiss();},0);
    }else{
      const button=card.querySelector('.pm-accept');
      button.onclick=async()=>{
        button.disabled=true;
        const ok=await accept(item);
        if(current!==item.notice)return;
        if(ok)dismiss();
        else {button.disabled=false;button.textContent='Try again';}
      };
    }
    card.querySelector('.pm-dismiss').onclick=dismiss;
    place();
    card.hidden=false;
    arm();
    call(current);
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)quiet();});
  return data=>{
    items=[...(data.invites||[]),...(data.friends||[]).filter(f=>f.incoming&&!f.accepted)];
    const count=items.length;
    if(count)profile.dataset.pending=count>9?'9+':String(count);
    else delete profile.dataset.pending;
    profile.ariaLabel=count?'Player hub, '+count+' pending':'Player hub';
    if(current && !items.some(i=>i.notice===current))dismiss();
    else showNext();
    if(!data.me)quiet();
  };
}
