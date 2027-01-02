// Used by the production origin and the private pilot. Guest stats stay in app.js.
(()=>{
  const profile=$('#profile'), modal=$('#modal'), body=$('#modalBody');
  const localStats=profile.onclick;
  const colours=['Lime','Lagoon','Candy','Sunset','Mango','Ice'];
  const monkey=n=>`<img class="pm-monkey pm-${n}" src="/assets/playing-monkey.svg" alt="">`;
  const gameName=id=>allGames.find(game=>game.url==='/games/'+id+'/')?.name||id;
  let page='profile',weekly=true,data={board:[]},busy=false,selected=0;
  const notices=playerNotices({profile,modal,gameName,accept:item=>load('accept',{name:item.name},'Friend added.',true)});
  let pendingPoll,pollTimer;
  const btn=(action,label,name='',style='')=>`<button type="button" class="${style}" data-do="${action}" data-name="${name}">${label}</button>`;
  const nameField='<input name="name" autocomplete="username" maxlength="18" required placeholder="Player name" aria-label="Player name" autocapitalize="none" spellcheck="false">';
  const pass=creating=>`<input type="password" name="password" autocomplete="${creating?'new':'current'}-password" required minlength="12" maxlength="128" placeholder="Password" aria-label="Password">`;
  const avatars=()=>`<fieldset><legend>Choose your monkey</legend><div class="pm-avatars">${colours.map((label,i)=>
    `<label title="${label}"><input type="radio" name="avatar" value="${i}" aria-label="${label}" ${selected===i?'checked':''}>${monkey(i)}</label>`).join('')}</div></fieldset>`;
  function account(){
    if(!data.me){
      const create=page==='register';
      return `<h3>${create?'Create your player':'Welcome back'}</h3>
        <p>Use a nickname without personal details and a unique password of 12–128 characters. Save it somewhere safe. There’s no password reset.</p>
        <form method="post" data-action="${create?'register':'login'}">${nameField}${pass(create)}${create?avatars():''}
        <button class="pm-main">${create?'Create account':'Sign in'}</button></form>
        ${btn(create?'profile':'register',create?'Already registered? Sign in':'Create an account','','pm-link')}
        <p>Guest play stays available. Sign in before joining a room. This server saves your profile, friends and results. Sessions last up to seven days. <a href="/privacy/#accounts" target="_blank" rel="noopener">Account privacy</a></p>`;
    }
    if(page==='settings')return `<h3>Player settings</h3><form method="post" data-action="profile">
      ${avatars()}<label class="pm-opt"><input type="checkbox" name="listed" ${data.me.listed?'checked':''}>Show my name, avatar and wins on the leaderboard</label>
      <label class="pm-opt"><input type="checkbox" name="requests" ${data.me.requests?'checked':''}>Allow new friend requests</label>
      <button class="pm-main">Save profile</button></form>
      <p>Signing out pauses access to your seat. Sign back in and refresh the match tab to resume.</p>
      <div class="pm-row">${btn('logout','Sign out')}${btn('deletePage','Delete account','','pm-danger')}</div>`;
    if(page==='deletePage')return `<h3>Delete your account?</h3><p>This permanently removes your profile, sessions, friendships and results. Room messages and reports keep their usual expiry. Browser saves stay here.</p>
      <form method="post" data-action="delete">${pass(false)}<button class="pm-danger">Permanently delete</button>${btn('settings','Cancel')}</form>`;
    return `<div class="pm-stats"><div><b>${data.stats.played}</b>Played</div><div><b>${data.stats.wins}</b>Wins</div><div><b>${data.friends.filter(f=>f.accepted).length}</b>Friends</div></div>
      <div class="pm-row"><h3>Recent matches</h3>${btn('settings','Edit profile')}</div>
      ${data.history.map(r=>`<a class="pm-row" href="/games/${r.game}/"><span>${gameName(r.game)}<small>${new Date(r.ended).toLocaleDateString()}</small></span><b class="${r.outcome==='Win'?'pm-win':''}">${r.outcome}</b></a>`).join('')||'<p>Finish a match with signed-in players to see your results here. Games with withdrawals don’t count.</p>'}
      ${btn('logout','Sign out','','pm-link')}`;
  }
  function friends(){
    if(!data.me)return `<h3>Play with friends</h3><p>Sign in before creating a room to send invitations to your friends.</p>${btn('profile','Sign in','','pm-link')}`;
    return `<h3>Add a friend</h3><form method="post" class="pm-add" data-action="request">${nameField.replace('username','off')}<button class="pm-main">Send request</button></form>
      <div id="pm-social">${socialList()}</div>`;
  }
  function socialList(){
    const code=$('#invite')?.getClientRects().length && $('#codeText')?.textContent;
    const rows=data.friends.map(f=>{
      const tools=f.accepted?(code?btn('invite','Invite',f.name,'pm-main'):''):f.incoming?btn('accept','Accept',f.name,'pm-main'):'';
      return `<div class="pm-row">${monkey(f.avatar)}<span>${f.name}<small>${f.accepted?'Friends':f.incoming?'Friend request':'Request sent'}</small></span>
        <div class="pm-actions">${tools}${btn('remove',f.accepted?'Remove':f.incoming?'Decline':'Cancel',f.name)}</div></div>`;
    }).join('');
    return `${data.invites.map(i=>`<div class="pm-row">${monkey(i.avatar)}<span>${i.name}<small>${gameName(i.game)}</small></span><a class="pm-main" href="/games/${i.game}/#room=${i.code}" target="_blank" rel="noopener">Open invite ↗</a></div>`).join('')}
      <div class="pm-row"><h3>Your friends</h3>${btn('friends','Refresh')}</div>
      <p>${code?'Invite a friend to this room. Links last up to 15 minutes.':'Create a private room and choose Invite friends. New invites and requests appear here automatically.'}</p>${rows}`;
  }
  function rankings(){
    return `<div class="pm-row"><h3>Most wins</h3><div class="pm-actions">${btn('week','This week','',weekly?'pm-on':'')}${btn('all','All time','',weekly?'':'pm-on')}</div></div>
      <p>Top 50 players on this server who chose to be listed. ${weekly?'Week starts Monday at 00:00 UTC.':''}</p>
      ${data.board.map((r,i)=>`<div class="pm-row"><strong>#${i+1}</strong>${monkey(r.avatar)}<span>${r.name}</span><b class="pm-win">${r.wins} ${r.wins===1?'win':'wins'}</b></div>`).join('')||'<p>No wins yet. Enable listing in Edit profile to enter the standings.</p>'}`;
  }
  function render(message=''){
    const count=(data.invites?.length||0)+(data.friends?.filter(f=>!f.accepted && f.incoming).length||0);
    const name=data.me?.name||'Player hub';
    modal.classList.add('pm-open');
    body.innerHTML=`<section class="pm">
      <div class="pm-cover">${monkey(data.me?.avatar??0)}<div><small>PLAYINGMONKEY</small><h2>${name}</h2></div></div>
      <div class="pm-tabs">${[['profile','Profile'],['friends','Friends'+(count?' ('+count+')':'')],['ranks','Rankings']].map(([key,label])=>
        btn(key,label,'',(page==='friends'||page==='ranks'?page:'profile')===key?'pm-on':'')).join('')}</div>
      <div class="pm-content"><div id="pm-note" role="status"></div>${page==='friends'?friends():page==='ranks'?rankings():account()}
      <div class="pm-footer">${btn('local','My browser stats →','','pm-link')}</div></div></section>`;
    $('#pm-note').textContent=message;
    modal.scrollTop=0;
  }
  function badge(){
    profile.innerHTML=monkey(data.me?.avatar??0)+'<span>'+(data.me?'My profile':'Sign in')+'</span>';
    profile.title=data.me?.name||'Player hub';
    profile.ariaLabel='Player hub';
  }
  function updateSocial(){
    notices(data);
    const tab=body.querySelector('.pm-tabs [data-do=friends]');
    if(!tab || !data.me)return;
    const count=data.invites.length+data.friends.filter(f=>f.incoming&&!f.accepted).length;
    tab.textContent='Friends'+(count?' ('+count+')':'');
    const list=$('#pm-social');
    if(!list)return;
    // Keep the name field, caret and any unsaved profile edits intact.
    list.innerHTML=socialList();
  }
  function schedule(delay=4000){
    clearTimeout(pollTimer);
    if(data.me && !document.hidden)pollTimer=setTimeout(checkInbox,delay);
  }
  async function checkInbox(){
    if(!data.me || document.hidden || busy || pendingPoll)return;
    const controller=new AbortController();
    pendingPoll=controller;
    const timeout=setTimeout(()=>controller.abort(),10000);
    let delay=4000;
    try{
      const response=await fetch('/api/players',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'inbox'}),signal:controller.signal});
      const incoming=await response.json();
      if(controller!==pendingPoll || document.hidden)return;
      if(response.status===401 || (response.ok && incoming.name!==data.me.name))return load();
      if(!response.ok)throw Error();
      const changed=JSON.stringify(incoming.friends)!==JSON.stringify(data.friends) ||
        JSON.stringify(incoming.invites)!==JSON.stringify(data.invites);
      data.friends=incoming.friends;
      data.invites=incoming.invites;
      if(changed)updateSocial();
      else notices(data);
    }catch{delay=12000;}
    finally{
      clearTimeout(timeout);
      if(controller===pendingPoll){pendingPoll=null;schedule(delay);}
    }
  }
  function cancelPoll(){
    clearTimeout(pollTimer);
    pendingPoll?.abort();
    pendingPoll=null;
  }
  document.addEventListener('visibilitychange',()=>document.hidden?cancelPoll():schedule(0));
  async function load(action='view',extra={},message='',quick=false){
    if(busy)return;
    cancelPoll();
    busy=true;
    modal.setAttribute('aria-busy','true');
    try{
      const response=await fetch('/api/players',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action,weekly,...extra}),signal:AbortSignal.timeout(12000)});
      const result=await response.json();
      if(!response.ok)throw Object.assign(Error(result.error),{expired:response.status===401 && action!=='login'});
      data=result;
      badge();
      if(quick && page!=='profile'){
        updateSocial();
        return true;
      }
      notices(data);
      selected=data.me?.avatar??0;
      if(['profile','register','login','logout','delete'].includes(action))page='profile';
      if(modal.open && modal.classList.contains('pm-open'))render(message);
      return true;
    }catch(error){
      const note=$('#pm-note');
      if(error.expired){data={board:[]};badge();notices(data);page='profile';if(note)render(error.message);return;}
      if(note){
        note.textContent=error.message||'Unable to connect. Try again.';
        modal.scrollTop=0;
      }
    }finally{
      busy=false;
      schedule();
      modal.removeAttribute('aria-busy');
    }
  }
  function open(target){
    page=target;
    window.pauseGame?.();
    modal.classList.add('pm-open');
    body.innerHTML='<div class="pm pm-content"><p id="pm-note" role="status">Loading player hub…</p></div>';
    modal.showModal();
    load();
  }
  profile.onclick=()=>open('profile');
  modal.addEventListener('close',()=>{modal.classList.remove('pm-open');body.querySelector('.pm')?.remove();});
  body.addEventListener('submit',e=>{
    if(!e.target.matches('.pm form'))return;
    e.preventDefault();
    const fields=Object.fromEntries(new FormData(e.target));
    if('avatar' in fields)fields.avatar=Number(fields.avatar);
    if(e.target.dataset.action==='profile'){
      fields.listed=!!fields.listed;
      fields.requests=!!fields.requests;
    }
    load(e.target.dataset.action,fields,e.target.dataset.action==='request'?'Request sent.':'');
  });
  body.addEventListener('click',e=>{
    const b=e.target.closest('.pm [data-do]');
    if(!b||busy)return;
    const {do:action,name}=b.dataset;
    if(action==='local'){
      modal.classList.remove('pm-open');
      localStats();
    }else if(['logout','request','accept','remove','invite'].includes(action)){
      load(action,{name,code:$('#codeText')?.textContent},action==='invite'?'Invitation sent to '+name+'.':'');
    }else if(['week','all','friends','ranks','profile'].includes(action)){
      if(action==='week'||action==='all')weekly=action==='week';
      else page=action;
      load();
    }else{
      page=action;
      render();
    }
  });
  window.addEventListener('pageshow',e=>{if(e.persisted)load();});
  if($('#invite')){
    const invite=document.createElement('button');
    invite.id='pm-invite';
    invite.textContent='Invite friends';
    invite.onclick=()=>open('friends');
    $('#invite').append(invite);
  }
  badge();
  load('session');
})();
