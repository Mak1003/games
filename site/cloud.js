// Loaded only on the self-hosted arcade. A linked player opts in explicitly.
// The browser stores ordinary game data, never the Google access token.
window.pmCloud=(()=>{
  // Use server time for the grant and favorite changes even on a device with a skewed clock.
  let offset=0;
  const nowMs=()=>Math.round(performance.now()+offset);
  const {merge,favoritesOf}=progressRules(allGames,nowMs);
  const scope='https://www.googleapis.com/auth/drive.appdata';
  let player,key,record,base=[],timer,poll,working=false,status='',ready=false,confirm=false;
  let revision=0,dirty=false,blocked=false;
  const connected=()=>player?.grant && player.until>nowMs();
  const read=k=>{try{return JSON.parse(localStorage.getItem(k));}catch{return null;}};
  const button=(id,label,cls='')=>`<button type="button" class="${cls}" data-cloud="${id}">${label}</button>`;
  function draw(){
    const box=$('#pm-cloud');
    if(!box||!player)return;
    const active=connected();
    const importing=box.querySelector('#pm-import')?.checked;
    box.innerHTML=`<div class="pm-sky">
      <svg viewBox="0 0 40 40" width="42" height="42" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 29H9a7 7 0 0 1 0-14 11 11 0 0 1 21-1 8 8 0 0 1 1 15h-3M20 34V17m-6 6 6-6 6 6"/></svg>
      <div><h3>Google Drive</h3><small>${active?(blocked?'Sync needs attention':'Auto-sync on'):key?'Sync paused':'Optional cloud saves'}</small></div></div>
      <div class="pm-cloud-status" role="status"></div>
      ${active?`<p>Best scores, level progress, Daily Run best and favorites sync as you play. Reconnect when Google permission expires.</p>
        <div class="pm-row">${button('sync',blocked?'Retry sync':'Sync now','pm-main')}${button('pause','Pause sync')}</div>
        ${confirm?`<p>Delete the cloud copy and stop sync on all devices? Browser copies will stay. Reconnecting can upload them again.</p>
        <div class="pm-row">${button('erase','Delete Drive save','pm-danger')}${button('cancel','Cancel')}</div>`:button('confirm','Delete cloud copy','pm-link')}`:
        `<p>Connect the same Google account you use here. We’ll merge favorites, level progress and best scores with a compressed save in PlayingMonkey’s private Drive folder.</p>
        <p>Higher scores and the latest favorite changes win. We keep the temporary permission in server memory for up to an hour. Other Drive files stay private.</p>
        ${!key?'<label class="pm-opt"><input type="checkbox" id="pm-import">Include existing saves from this browser</label>':''}
        ${button('connect',ready?'Connect Google Drive':'Preparing Google…','pm-main')}`}
      <p><a href="/privacy/#cloud" target="_blank" rel="noopener">Cloud save privacy</a></p>`;
    if(importing&&box.querySelector('#pm-import'))box.querySelector('#pm-import').checked=true;
    box.querySelector('[role=status]').textContent=status;
    for(const b of box.querySelectorAll('button'))b.disabled=working||(!ready&&b.dataset.cloud==='connect');
  }
  function persist(){
    localStorage.setItem(key,JSON.stringify({progress:record,sound:state.sound,rounds:state.rounds,
      daily:state.daily||0,dirty}));
  }
  function apply(data){
    // Keep a distinct snapshot for comparison when a game mutates its score in place.
    state.best={...data.best};
    state.levels=structuredClone(data.levels||{});
    state.saved=record?favoritesOf(data):data.saved||[];
    base=[...state.saved];
    state.runDay=data.runDay;
    state.runBest=data.runBest;
    favorites();
    window.dispatchEvent(new Event('pm-progress'));
  }
  function select(slot,include=false){
    const prev=!!key;
    key=slot?'pm.drive.'+slot:null;
    record=null;
    dirty=false;
    if(!key){
      if(prev){
        const guest=read('pixelrush')||{};
        Object.assign(state,{sound:guest.sound??true,rounds:guest.rounds||0,daily:guest.daily||0});
        apply(guest);
        sound();
      }
      return;
    }
    const saved=read(key);
    const initial=include?read('pixelrush'):null;
    record=merge(saved?.progress||{},initial||{});
    if(Array.isArray(initial?.saved))for(const [i,id] of initial.saved.entries())if(gamesByNumber.has(id)&&!record.hearts[id])
      record.hearts[id]=initial.saved.length-i;
    dirty=!!(saved?.dirty||initial);
    state.sound=saved?.sound??state.sound;
    state.rounds=saved?.rounds??initial?.rounds??0;
    state.daily=saved?.daily??initial?.daily??0;
    apply(record);
    sound();
    try{persist();}catch{status='Browser storage is unavailable.';}
  }
  function schedule(ms=1400){
    clearTimeout(timer);
    if(connected()&&key)timer=setTimeout(sync,ms);
  }
  function monitor(){
    clearInterval(poll);
    if(connected()&&key)poll=setInterval(()=>{
      if(!connected()){clearInterval(poll);status='Reconnect to continue syncing.';draw();}
      else if(!document.hidden&&!working&&!confirm)sync();
    },90000);
  }
  function setClock(next){
    offset=(next?.serverTime||Date.now())-performance.now();
  }
  function playerChanged(next){
    setClock(next);
    if(player?.slot===next?.slot && player?.grant===next?.grant)return;
    revision++;
    working=confirm=blocked=false;
    status='';
    clearTimeout(timer);
    const same=player && player.slot===next?.slot;
    player=next;
    if(!same)select(player&&(connected()||read('pm.drive.'+player.slot))?player.slot:null);
    else if(!key&&connected())select(player.slot);
    monitor();
    if(connected())schedule(dirty?300:900);
    draw();
  }
  async function call(action,payload={}){
    const response=await fetch('/api/players',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action,slot:player.slot,grant:player.grant,...payload}),signal:AbortSignal.timeout(14000)});
    const result=await response.json();
    if(!response.ok)throw Object.assign(Error(result.error),{status:response.status});
    return result;
  }
  function problem(error){
    blocked=true;
    if([401,403].includes(error.status)){
      player.grant=undefined;
      clearInterval(poll);
      clearTimeout(timer);
    }
    status=error.status?error.message:'Could not sync. Your browser copy is unchanged.';
    if(!error.status||error.status>=500)schedule(20000);
  }
  async function sync(){
    if(!connected()||!key||working||confirm)return;
    const old=revision;
    working=true;
    status='Syncing…';
    draw();
    try{
      const {progress}=await call('cloudSync',{progress:record});
      if(old!==revision)return;
      const current=read(key);
      record=merge(merge(record,current?.progress||{}),progress);
      dirty=JSON.stringify(record)!==JSON.stringify(progress);
      apply(record);
      persist();
      blocked=false;
      status='Synced at '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
      if(dirty)schedule();
    }catch(e){if(old===revision)problem(e);}
    finally{if(old===revision){working=false;draw();}}
  }
  function save(){
    if(!key)return false;
    const now=nowMs();
    const latest=merge(record,read(key)?.progress||{});
    const update=merge(latest,state);
    for(const id of new Set([...state.saved,...base])){
      const on=state.saved.includes(id);
      if(on!==base.includes(id)&&gamesByNumber.has(id))
        update.hearts[id]=(on?1:-1)*Math.max(now,Math.abs(latest.hearts[id]||0)+1);
    }
    base=[...state.saved];
    if(JSON.stringify(update)!==JSON.stringify(record)){
      dirty=true;
      record=update;
      schedule();
    }
    persist();
    return true;
  }
  function connect(importGuest){
    const old=revision;
    working=true;
    status='Choose your linked Google account.';
    draw();
    const cancel=message=>{if(old===revision){working=false;status=message;draw();}};
    try{
      const auth=window.google.accounts.oauth2;
      const client=auth.initTokenClient({
        client_id:player.clientId,scope:'openid '+scope,include_granted_scopes:false,
        error_callback:()=>cancel('Google Drive was not connected. Allow pop-ups and try again.'),
        callback:async result=>{
          if(old!==revision)return;
          if(result.error||!result.access_token||!auth.hasGrantedAllScopes(result,'openid',scope))
            return cancel('Drive permission was not granted. You can keep playing locally.');
          try{
            const next=await call('cloudConnect',{access:result.access_token,expires:Number(result.expires_in)});
            if(old!==revision)return;
            setClock(next);
            player=next;
            blocked=false;
            if(!key)select(player.slot,importGuest);
            working=false;
            monitor();
            sync();
          }catch(e){if(old===revision){working=false;problem(e);draw();}}
        }
      });
      client.requestAccessToken({prompt:blocked?'select_account consent':'select_account'});
    }catch{cancel('Google Drive is unavailable. Reload and try again.');}
  }
  function panel(loader){
    confirm=false;
    const box=$('#pm-cloud');
    draw();
    if(!connected()&&!ready)loader().then(()=>{
      ready=!!window.google?.accounts?.oauth2;
      if(!ready)status='Google Drive is unavailable. Reload to try again.';
      draw();
    }).catch(()=>{status='Unable to load Google. Reopen this panel to try again.';draw();});
    box.onclick=async event=>{
      const action=event.target.closest('[data-cloud]')?.dataset.cloud;
      if(!action||working)return;
      if(action==='connect')return connect(!!$('#pm-import')?.checked);
      if(action==='sync')return sync();
      if(action==='confirm'||action==='cancel'){confirm=action==='confirm';draw();return;}
      if(action!=='pause'&&!(action==='erase'&&confirm))return;
      const old=revision;
      working=true;
      draw();
      try{
        await call(action==='pause'?'cloudPause':'cloudErase',{confirm});
        if(old!==revision)return;
        player.grant=undefined;
        blocked=false;
        clearTimeout(timer);
        clearInterval(poll);
        status=action==='erase'?'Cloud copy deleted. Local saves remain.':'Paused on this session. Your saves are still here.';
      }catch(e){if(old===revision)problem(e);}
      finally{if(old===revision){working=confirm=false;panel(loader);}}
    };
  }
  window.addEventListener('storage',e=>{
    if(!key||e.key!==key||!e.newValue)return;
    const latest=read(key);
    if(latest?.progress){record=merge(record,latest.progress);apply(record);}
  });
  window.addEventListener('online',()=>schedule(300));
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&connected())schedule(750);
  });
  return {save,active:()=>!!key,player:playerChanged,panel};
})();
