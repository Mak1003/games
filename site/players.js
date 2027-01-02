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
  let googleScript,ticket;
  function loadGoogle(){
    if(!googleScript)googleScript=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='https://accounts.google.com/gsi/client';
      script.async=true;
      const timeout=setTimeout(()=>reject(Error('Timeout')),12000);
      script.onload=()=>{clearTimeout(timeout);resolve();};
      script.onerror=()=>{clearTimeout(timeout);reject(Error('Unavailable'));};
      document.head.append(script);
    }).catch(error=>{googleScript=null;throw error;});
    return googleScript;
  }
  function googlePanel(label){
    return `<div class="pm-google-box"><p>${label}</p><div id="pm-google" role="status">Opening Google sign-in…</div>
      ${btn(data.me?'settings':'profile','Back','','pm-link')}</div>`;
  }
  function googleProblem(message){
    ticket=undefined;
    page='googleError';
    render(message||'Google sign-in was interrupted. Please try again.');
    $('#pm-note').focus({preventScroll:true});
  }
  function showGoogle({clientId,nonce},purpose){
    const box=$('#pm-google');
    if(!box)return;
    loadGoogle().then(()=>{
      if(!box.isConnected || !modal.open)return;
      const gis=window.google.accounts.id;
      gis.initialize({client_id:clientId,nonce,auto_select:false,ux_mode:'popup',
        callback:response=>{
          if(!box.isConnected || !modal.open || busy || box.dataset.verifying)return;
          const credential=response?.credential;
          if(!credential)return googleProblem('Google did not return a sign-in. Choose your account again.');
          box.dataset.verifying='true';
          box.textContent='Verifying your Google account…';
          load('googleFinish',{purpose,credential},purpose==='link'?'Google account linked.':'');
        }});
      box.replaceChildren();
      gis.renderButton(box,{type:'standard',size:'large',shape:'pill',theme:'outline',
        text:'continue_with',width:Math.min(340,Math.floor(box.clientWidth))});
    }).catch(()=>{
      googleScript=null;
      if(box.isConnected && modal.open)googleProblem('Could not open Google. Check your connection and allow accounts.google.com.');
    });
  }
  function account(){
    if(page==='googleError')return `<div class="pm-google-error">
      ${btn(!data.me?'googleLogin':data.me.googleOnly?'verifyDelete':'googleLink','Try Google again','','pm-main')}
      ${btn(data.me?'settings':'profile',data.me?'Back to settings':'Other sign-in options','','pm-link')}</div>`;
    if(page==='googleVerify')return googlePanel(data.me?.googleOnly?'Verify the linked Google account to continue with deletion.':
      data.me?'Choose the Google account to link to '+data.me.name+'.':'Sign in to your player profile or choose a nickname to create one.');
    if(page==='googleRegister' && !data.me)return `<h3>Choose your player name</h3>
      <p>Google verified your account. Choose a public nickname and monkey to finish. No password needed.</p>
      <form method="post" data-action="googleRegister">${nameField.replace('username','off')}${avatars()}
        <button class="pm-main">Create Google profile</button></form>
      <p>Already play here? Sign in with your password and choose Link Google in Edit profile to keep your progress.</p>
      ${btn('profile','Back to sign in','','pm-link')}`;

    if(!data.me){
      const create=page==='register';
      return `<h3>${create?'Create your player':'Welcome back'}</h3>
        ${data.googleEnabled?`<button type="button" class="pm-google-choice" data-do="googleLogin">Sign in with Google</button>
        <div class="pm-divider">or use a password</div>`:''}
        ${create?'<p>Choose a nickname and a unique password of 12–128 characters. Save it somewhere safe. There’s no password reset.</p>':
          data.googleEnabled?'<p>Already have a player name? Sign in below and link Google in Edit profile to keep your progress.</p>':''}
        <form method="post" data-action="${create?'register':'login'}">${nameField}${pass(create)}${create?avatars():''}
        <button class="pm-main">${create?'Create account':'Sign in'}</button></form>
        ${btn(create?'profile':'register',create?'Already registered? Sign in':'Create an account','','pm-link')}
        <p>You can play as a guest. Sign in before joining a room to save match results. Sessions last up to seven days. <a href="/privacy/#accounts" target="_blank" rel="noopener">Account privacy</a></p>`;
    }
    if(page==='cloud' && data.me.cloud)return '<div id="pm-cloud"></div>';
    if(page==='googleLink'||page==='googleUnlink'){
      const link=page==='googleLink';
      return `<h3>${link?'Link Google':'Unlink Google'}</h3>
        <p>${link?'Confirm your PlayingMonkey password, then choose your Google account. Your nickname, friends and match history stay the same.':'You’ll use your PlayingMonkey password to sign in. Other sessions will sign out.'}</p>
        <form method="post" data-action="${page}">${pass(false)}
        <button class="pm-main">${link?'Choose Google account':'Unlink Google'}</button>${btn('settings','Cancel')}</form>`;
    }
    if(page==='googleDelete')return `<h3>Delete your player permanently?</h3>
      <p>This removes your PlayingMonkey account, friends and results. Your Google account stays active.</p>
      ${btn('confirmGoogleDelete','Permanently delete','','pm-danger')}${btn('settings','Cancel','','pm-link')}`;
    if(page==='settings')return `<h3>Player settings</h3><form method="post" data-action="profile">
      ${avatars()}<label class="pm-opt"><input type="checkbox" name="listed" ${data.me.listed?'checked':''}>Show my name, avatar and wins on the leaderboard</label>
      <label class="pm-opt"><input type="checkbox" name="requests" ${data.me.requests?'checked':''}>Allow new friend requests</label>
      <button class="pm-main">Save profile</button></form>
      ${data.me.googleLinked?`<div class="pm-row"><strong>Google linked</strong>${data.me.googleOnly?'':btn('googleUnlink','Unlink Google')}</div>`:
        data.googleEnabled?`<div class="pm-row"><strong>Sign in faster</strong>${btn('googleLink','Link Google')}</div>`:''}
      <p>Signing out pauses access to your seat. Sign back in and refresh the match tab to resume.</p>
      <div class="pm-row">${btn('logout','Sign out')}${btn('deletePage','Delete account','','pm-danger')}</div>`;
    if(page==='deletePage')return `<h3>Delete your account?</h3><p>This permanently removes your profile, sessions, friendships and results. Room messages and reports keep their usual expiry. Browser saves stay here. Delete any Drive save first under Profile → Google Drive.</p>
      ${data.me.googleOnly?`${btn('verifyDelete','Confirm with Google','','pm-danger')}${btn('settings','Cancel','','pm-link')}`:
      `<form method="post" data-action="delete">${pass(false)}<button class="pm-danger">Permanently delete</button>${btn('settings','Cancel')}</form>`}`;
    return `<div class="pm-stats"><div><b>${data.stats.played}</b>Played</div><div><b>${data.stats.wins}</b>Wins</div><div><b>${data.friends.filter(f=>f.accepted).length}</b>Friends</div></div>
      ${data.me.googleLinked?'<p class="pm-linked">Google account linked</p>':
        data.googleEnabled?`<div class="pm-row pm-connect"><strong>Sign in with Google</strong>${btn('googleLink','Link Google','','pm-main')}</div>`:''}
      ${data.me.cloud?'<div class="pm-row pm-drive-row"><strong>Cloud saves</strong>'+btn('cloud','Google Drive')+'</div>':''}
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
      <div class="pm-content"><div id="pm-note" tabindex="-1" role="${page==='googleError'?'alert':'status'}"></div>${page==='friends'?friends():page==='ranks'?rankings():account()}
      <div class="pm-footer">${btn('local','My browser stats →','','pm-link')}</div></div></section>`;
    if($('#pm-cloud'))window.pmCloud?.panel(loadGoogle);
    $('#pm-note').textContent=message;
    modal.scrollTop=0;
  }
  function badge(){
    window.pmCloud?.player(data.me?.cloud);
    profile.innerHTML=monkey(data.me?.avatar??0)+'<span>'+(data.me?'My profile':'Sign in')+'</span>';
    profile.title=data.me?.name||'Player hub';
    profile.ariaLabel=data.me?'Player hub':'Sign in or open player hub';
    profile.classList.toggle('pm-guest',!data.me);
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
  async function requestPlayer(action,extra={}){
    const response=await fetch('/api/players',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action,weekly,...extra}),signal:AbortSignal.timeout(12000)});
    const result=await response.json().catch(()=>null);
    if(!response.ok || !result || typeof result!=='object'){
      throw Object.assign(Error(result?.error || 'The player server did not respond as expected. Please try again.'),{
        expired:response.status===401 && action!=='login',status:response.status,field:result?.field
      });
    }
    return result;
  }
  async function googleSignIn(action,extra){
    // The session cookie may have arrived even if the response body was lost.
    // Read the session once instead of replaying the single-use Google credential.
    let result;
    try{
      result=await requestPlayer(action,extra);
      if(action==='googleFinish' && result.next==='googleRegister' && result.ticket)return result;
    }catch(error){
      if(error.status>=400 && error.status<500)throw error;
      const recovered=await requestPlayer('session').catch(()=>null);
      if(recovered?.me?.googleLinked)return recovered;
      throw error;
    }
    if(!result.me?.googleLinked)throw Error('PlayingMonkey could not confirm your Google sign-in. Try again.');
    const session=await requestPlayer('session');
    if(!session.me?.googleLinked || session.me.name!==result.me.name)
      throw Error('Your browser did not keep the player session. Allow cookies for playingmonkey.in and try again.');
    return session;
  }
  async function load(action='view',extra={},message='',quick=false){
    if(busy)return;
    cancelPoll();
    busy=true;
    modal.setAttribute('aria-busy','true');
    try{
      // A retry can follow a lost session check. Recover an already signed-in
      // player before asking Google for another account.
      if(action==='googleStart' && page==='googleError' && extra.purpose==='login'){
        const session=await requestPlayer('session');
        if(session.me){
          data=session;
          page='profile';
          selected=data.me.avatar;
          badge();
          notices(data);
          if(modal.open && modal.classList.contains('pm-open'))render();
          return true;
        }
      }
      const signingIn=action==='googleRegister'||(action==='googleFinish' && extra.purpose==='login');
      const result=await (signingIn?googleSignIn(action,extra):requestPlayer(action,extra));
      if(action==='googleStart'){
        if(!result.nonce || !result.clientId)throw Error('Could not start Google sign-in. Please try again.');
        page='googleVerify';
        if(modal.open && modal.classList.contains('pm-open')){
          render();
          showGoogle(result,extra.purpose);
        }
        return;
      }
      if(result.next){
        ticket=result.ticket;
        page=result.next;
        if(modal.open && modal.classList.contains('pm-open'))render();
        return;
      }
      if(!quick)ticket=undefined;
      data=result;
      badge();
      if(quick && page!=='profile'){
        updateSocial();
        return true;
      }
      notices(data);
      selected=data.me?.avatar??0;
      if(['profile','register','login','logout','delete','googleFinish','googleRegister','googleUnlink','googleDelete'].includes(action))page='profile';
      if(action==='logout'||action==='googleDelete'||action==='delete')window.google?.accounts?.id?.disableAutoSelect?.();
      if(modal.open && modal.classList.contains('pm-open'))render(message);
      return true;
    }catch(error){
      const note=$('#pm-note');
      if(error.expired){data={board:[],googleEnabled:data.googleEnabled};badge();notices(data);}
      if(action==='googleFinish' || action==='googleStart' ||
         (action==='googleRegister' && error.field!=='name' && ![400,429].includes(error.status))){
        if(modal.open && modal.classList.contains('pm-open'))
          googleProblem(error instanceof TypeError || error.name==='TimeoutError'
            ? 'Connection lost during Google sign-in. Please try again.' : error.message);
        return;
      }
      if(error.expired){page='profile';if(note)render(error.message);return;}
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
  modal.addEventListener('close',()=>{ticket=undefined;modal.classList.remove('pm-open');body.querySelector('.pm')?.remove();});
  body.addEventListener('submit',e=>{
    if(!e.target.matches('.pm form'))return;
    e.preventDefault();
    const fields=Object.fromEntries(new FormData(e.target));
    if(e.target.dataset.action==='googleLink'){
      e.target.reset();
      return load('googleStart',{purpose:'link',password:fields.password});
    }
    if(e.target.dataset.action==='googleRegister')fields.ticket=ticket;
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
    if(action==='googleLogin'||action==='verifyDelete'){
      load('googleStart',{purpose:action==='verifyDelete'?'delete':'login'});
    }else if(action==='confirmGoogleDelete'){
      load('googleDelete',{ticket},'Player account deleted.');
    }else if(action==='local'){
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
  window.addEventListener('pageshow',e=>{
    // Restoring the tab must not replace the Google button or discard a pending nickname ticket.
    if(e.persisted && !(modal.open && page.startsWith('google')))load();
  });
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
