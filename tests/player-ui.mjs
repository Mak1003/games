import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn,execFileSync} from 'node:child_process';
import {writeFileSync,existsSync,cpSync,mkdtempSync,rmSync} from 'node:fs';
import {join as joinPath} from 'node:path';
import {tmpdir} from 'node:os';
import http from 'node:http';

// In release mode browser DNS is disabled and all requests use this loopback
// adapter. Chrome still enforces HTTPS cookie policy on the production origin.
const release=process.argv.includes('--production');
const origin='https://playingmonkey.in';
const home=mkdtempSync(joinPath(tmpdir(),'pm-hub-'));
async function intercept(route,port){
  const request=route.request(),url=new URL(request.url());
  if(url.origin!==origin)return route.abort();
  const {origin:from,cookie,'content-type':type}=await request.allHeaders();
  const headers={host:url.host};
  if(from)headers.origin=from;
  if(cookie)headers.cookie=cookie;
  if(type)headers['content-type']=type;
  const response=await new Promise((resolve,reject)=>{
    const req=http.request({hostname:'127.0.0.1',port,method:request.method(),path:url.pathname+url.search,headers},res=>{
      const parts=[];
      res.on('data',chunk=>parts.push(chunk));
      res.on('error',reject);
      res.on('end',()=>{
        const headers={...res.headers};
        delete headers.connection;
        delete headers['keep-alive'];
        delete headers['transfer-encoding'];
        if(headers['set-cookie'])headers['set-cookie']=headers['set-cookie'][0];
        resolve({status:res.statusCode,headers,body:Buffer.concat(parts)});
      });
    });
    req.on('error',reject);
    req.end(request.postDataBuffer());
  });
  await route.fulfill(response);
}

// Use an ephemeral issuer only in the disposable child. Production has no
// key override or test authentication endpoint.
let browser,server,fixture;
const preload=[];
let sdkLoads=0;
async function browserRoute(route,port){
  if(route.request().url()!=='https://accounts.google.com/gsi/client')return intercept(route,port);
  sdkLoads++;
  return route.fulfill({contentType:'application/javascript',body:`
    let config;
    window.google={accounts:{oauth2:{
      initTokenClient(opts){
        if(opts.scope!=='openid https://www.googleapis.com/auth/drive.appdata'||opts.include_granted_scopes!==false)
          throw Error('Wrong scope');
        return {requestAccessToken(){opts.callback({access_token:'fake-drive-permission',expires_in:3600});}};
      },
      hasGrantedAllScopes(){return true;}
    },id:{
      initialize(options){config=options;},
      renderButton(container,options){
        const button=document.createElement('button');
        button.id='fixture-google';
        button.textContent='Choose test account';
        button.style.width=options.width+'px';
        button.onclick=async()=>config.callback({credential:await window.testSign(config.client_id,config.nonce)});
        container.append(button);
      }
    }}};
  `});
}
try{
  const env={HOME:home,PATH:process.env.PATH,PORT:'0'};
  if(release){
    fixture=await import('./google-fixture.mjs');
    const mock=`let file,disableDrive=true;
    globalThis.fetch=async (url,opts)=>{
      if(url==='https://openidconnect.googleapis.com/v1/userinfo')return Response.json({sub:'guest-google'});
      if(url.startsWith('https://www.googleapis.com/drive/v3/files?')){
        if(disableDrive){
          disableDrive=false;
          return Response.json({error:{details:[{reason:'SERVICE_DISABLED'}]}},{status:403});
        }
        return Response.json({files:file?[{id:'test'}]:[]});
      }
      if(url.endsWith('uploadType=multipart')){
        const start=opts.body.indexOf(Buffer.from([31,139]));
        file=opts.body.subarray(start,opts.body.indexOf('\\r\\n--',start));
        return Response.json({id:'test'});
      }
      if(url.endsWith('uploadType=media')){file=opts.body;return Response.json({id:'test'});}
      if(url.endsWith('test?alt=media'))return new Response(file);
      if(url.endsWith('/files/test')&&opts.method==='DELETE'){file=null;return new Response(null,{status:204});}
      if(String(url)!=='https://www.googleapis.com/oauth2/v3/certs')throw Error('External test request');
      if(!globalThis.retried){globalThis.retried=true;return new Response(null,{status:503});}
      return Response.json({keys:[${JSON.stringify(fixture.jwk)}]});
    }`;
    preload.push('--import','data:text/javascript,'+encodeURIComponent(mock));
    for(const path of ['site','scripts','server','ops','build.js','package.json'])
      cpSync(path,joinPath(home,path),{recursive:true});
    writeFileSync(joinPath(home,'ops/production/google-client-id'),fixture.clientId);
    execFileSync('bash',['ops/production/build.sh'],{cwd:home,env});
  }
  server=spawn(process.execPath,release?[...preload,'ops/production/server.mjs']:['scripts/local.mjs','--players'],{
    cwd:release?home:process.cwd(),env,stdio:['ignore','pipe','inherit']});
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)});
  const port=Number(String(line).match(/127\.0\.0\.1:(\d+)/)[1]);
  const base=release?origin:'http://127.0.0.1:'+port;
  browser=await chromium.launch({args:release?['--host-resolver-rules=MAP * ~NOTFOUND']:[],executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)});
  const errors=[];
  const watch=p=>p.on('pageerror',e=>errors.push(e.message));
  const host=await browser.newPage({viewport:{width:1280,height:820}});
  const guest=await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true});
  async function act(page,selector){
    const locator=page.locator(selector);
    if(page===host)await locator.click();
    else await locator.tap();
  }
  const menu=async(p,action)=>act(p,'.pm [data-do="'+action+'"]');
  for(const p of [host,guest]){
    watch(p);
    if(release){
      await p.context().route('**/*',route=>browserRoute(route,port));
      await p.exposeFunction('testSign',(client,nonce)=>{
        assert.equal(client,fixture.clientId);
        return fixture.token(nonce,{sub:p===host?'host-google':'guest-google',picture:'x'.repeat(1700)});
      });
    }
    await p.addInitScript(()=>{
      window.calls=0;
      const original=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        if(this.buffer?.duration>.8 && this.buffer?.duration<1.2)window.calls++;
        return original.apply(this,args);
      };
    });
    await p.goto(base+'/games/four-in-a-row/');
    if(release)await act(p,'#analyticsNo');
    if(release)await p.locator('#profile.pm-guest span').waitFor();
    await act(p,'#profile');
    if(release)await p.getByRole('button',{name:'Sign in with Google',exact:true}).waitFor();
    await menu(p,'local');
    await p.getByText('Saved in this browser').waitFor();
    await act(p,'#modal .close');
    await act(p,'#profile');
    if(release && p===guest){
      const before=sdkLoads;
      await p.waitForSelector('[data-do=googleLogin]');
      assert.equal(sdkLoads,before);
      await menu(p,'googleLogin');
      // Block the challenge cookie as a browser privacy setting might.
      await p.waitForSelector('#fixture-google');
      await p.context().clearCookies({name:'__Host-pm_google'});
      await act(p,'#fixture-google');
      await p.waitForSelector('.pm-google-error',{timeout:4000});
      assert.match(await p.innerText('#pm-note'),/cookie/i);
      assert.equal(await p.locator('.pm input[type=password]').count(),0);
      await menu(p,'googleLogin');
      await act(p,'#fixture-google');
      await p.waitForSelector('form[data-action=googleRegister]');
      assert.equal(await p.locator('.pm input[type=password]').count(),0);
      await p.fill('.pm [name=name]','Lime_One');
      await act(p,'.pm form .pm-main');
      await p.getByText('That name is taken. Choose another nickname.').waitFor();
      await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
      assert.equal(await p.inputValue('.pm [name=name]'),'Lime_One');
    }else await menu(p,'register');
    await p.fill('.pm [name=name]',p===host?'Lime_One':'Player_Two');
    if(!release||p===host)await p.fill('.pm [name=password]','Test account in memory');
    await act(p,'.pm [value="2"]');
    await act(p,'.pm form .pm-main');
    await p.waitForSelector('.pm-stats');
    if(release){
      const cookie=(await p.context().cookies()).find(c=>c.name==='__Host-pm_session');
      assert.ok(cookie?.httpOnly && cookie.secure && cookie.sameSite==='Strict' && cookie.path==='/');
      assert.equal(await p.evaluate(()=>document.cookie.includes('pm_session')),false);
    }
    if(release && p===host){
      await menu(p,'googleLink');
      await p.fill('.pm [name=password]','Test account in memory');
      await act(p,'form[data-action=googleLink] .pm-main');
      await act(p,'#fixture-google');
      await p.getByText('Google account linked.',{exact:true}).waitFor();
      await p.locator('.pm-linked').waitFor();
      assert.equal(await p.locator('[data-do=googleLink]').count(),0);
    }
    if(release){
      if(p===guest){
        await p.evaluate(()=>{state.saved=[1];state.best[1]=110;save();});
        await menu(p,'cloud');
        await p.check('#pm-import');
        await p.evaluate(()=>{
          window.realNow=Date.now;
          Date.now=()=>window.realNow()+7200000;
        });
        await act(p,'[data-cloud=connect]');
        await p.getByText(/Drive API is disabled/).waitFor({timeout:8000});
        await p.getByRole('button',{name:'Retry sync'}).click();
        await p.getByText(/Synced at/).waitFor({timeout:8000});
        assert.ok(await p.evaluate(()=>window.pmCloud.active()));
        assert.ok(await p.evaluate(()=>!JSON.stringify(localStorage).includes('fake-drive-permission')));
        await p.evaluate(()=>{state.saved=[2];state.best[1]=130;save();});
        await p.waitForResponse(r=>r.request().postData()?.includes('cloudSync'));
        await p.locator('[data-cloud=sync]:enabled').waitFor();
        await p.evaluate(()=>{state.best[1]=160;save();});
        await p.waitForResponse(r=>r.request().postData()?.includes('cloudSync') && r.request().postDataJSON().progress.best[1]===160,{timeout:6000});
        await p.locator('[data-cloud=sync]:enabled').waitFor();
        await p.evaluate(()=>{Date.now=window.realNow;});
        await act(p,'[data-cloud=pause]');
        await p.locator('[data-cloud=connect]').waitFor();
        await menu(p,'profile');
      }
      await menu(p,'logout');
      if(p===guest){
        await p.locator('form[data-action=login]').waitFor();
        assert.deepEqual(await p.evaluate(()=>state.saved),[1]);
        await p.evaluate(()=>{for(const k of Object.keys(localStorage))if(k.startsWith('pm.drive.'))localStorage.removeItem(k);});
      }
      await menu(p,'googleLogin');
      if(p===host){
        // An intermediary returned a guest response with HTTP 200.
        await p.route('**/api/players',route=>route.fulfill({json:{board:[],googleEnabled:true}}),{times:1});
        await act(p,'#fixture-google');
        await p.waitForSelector('.pm-google-error');
        assert.equal(await p.locator('[name=password]').count(),0);
        await menu(p,'googleLogin');
      }else{
        // Lose the response body after the browser received its session cookie.
        await p.waitForSelector('#fixture-google');
        await p.evaluate(()=>{
          const fetch=window.fetch;
          window.fetch=async(...args)=>{
            const res=await fetch(...args);
            if(args[0]==='/api/players' && JSON.parse(args[1].body).action==='googleFinish'){
              window.fetch=fetch;
              throw new TypeError('Connection interrupted');
            }
            return res;
          };
        });
      }
      await act(p,'#fixture-google');
      await p.waitForSelector('.pm-stats');
      assert.equal(await p.innerText('.pm-cover h2'),p===host?'Lime_One':'Player_Two');
      if(p===guest){
        await menu(p,'cloud');
        await act(p,'[data-cloud=connect]');
        await p.getByText(/Synced at/).waitFor({timeout:8000});
        assert.deepEqual(await p.evaluate(()=>[state.saved,state.best[1]]),[[2],160]);
        await act(p,'[data-cloud=confirm]');
        await act(p,'[data-cloud=erase]');
        await p.getByText(/Cloud copy deleted/).waitFor();
        console.log('Touch cloud import, automatic save, pause, restore, account separation and deletion passed.');
      }
      await p.reload();
      await p.waitForSelector('#profile:not(.pm-guest) .pm-monkey');
      await act(p,'#profile');
      await p.waitForSelector('.pm-stats');
      assert.equal(await p.innerText('.pm-cover h2'),p===host?'Lime_One':'Player_Two');
    }
    await menu(p,'settings');
    await act(p,'.pm-opt input[name=listed]');
    await act(p,'form[data-action=profile] button');
    await p.waitForSelector('.pm-stats');
    assert.ok(await p.evaluate(()=>document.querySelector('#modal').scrollWidth<=document.querySelector('#modal').clientWidth));
    await menu(p,'friends');
    await p.waitForSelector('.pm-add');
  }
  // Dismissal must leave requests available in Friends without replay on reload.
  await guest.fill('.pm-add input','Lime_One');
  await guest.press('.pm-add input','Enter');
  await guest.getByText('Request sent.').waitFor();
  await host.waitForSelector('#pm-notice .pm-dismiss');
  await host.click('#pm-notice .pm-dismiss');
  await host.waitForSelector('#pm-notice',{state:'hidden'});
  assert.equal(await host.getAttribute('#profile','data-pending'),'1');
  await host.reload();
  await host.waitForSelector('#profile[data-pending]');
  assert.equal(await host.isVisible('#pm-notice'),false);
  await host.click('#profile');
  await menu(host,'friends');
  await host.getByText('Decline',{exact:true}).click();
  await host.getByText('Decline',{exact:true}).waitFor({state:'hidden'});
  await guest.locator('#pm-social').getByText('Cancel',{exact:true}).waitFor({state:'hidden'});
  await guest.fill('.pm-add input','Unsent_draft');
  await host.fill('.pm-add input','Player_Two');
  await host.press('.pm-add input','Enter');
  await host.getByText('Request sent.').waitFor();
  const alert=guest.locator('#pm-notice');
  await alert.getByText('Friend request').waitFor();
  assert.match(await alert.innerText(),/Lime_One/);
  await guest.waitForFunction(()=>window.calls===1);
  assert.equal(await guest.inputValue('.pm-add input'),'Unsent_draft');
  assert.equal(await guest.getAttribute('#profile','data-pending'),'1');
  assert.equal(await alert.locator('.pm-vine').evaluate(n=>getComputedStyle(n).animationName),'pm-sway');
  await alert.locator('.pm-accept').tap();
  await alert.waitFor({state:'hidden'});
  assert.equal(await guest.inputValue('.pm-add input'),'Unsent_draft');
  assert.equal(await guest.getAttribute('#profile','data-pending'),null);
  await guest.getByText('Remove',{exact:true}).waitFor();
  await guest.tap('#modal .close');
  await guest.tap('#sound');
  await guest.emulateMedia({reducedMotion:'reduce'});
  await host.click('#modal .close');
  await host.click('.choices button:last-child');
  await host.click('#createRoom');
  await host.click('#pm-invite');
  await menu(host,'invite');
  await host.getByText('Invitation sent to Player_Two.').waitFor();
  await host.click('#modal .close');
  await alert.getByText('Game invitation').waitFor();
  assert.match(await alert.innerText(),/Four in a Row/i);
  assert.equal(await alert.locator('.pm-vine').evaluate(n=>getComputedStyle(n).animationName),'none');
  assert.equal(await guest.evaluate(()=>window.calls),1);
  assert.ok(await alert.evaluate(n=>n.getBoundingClientRect().right<=innerWidth));
  const [join]=await Promise.all([guest.context().waitForEvent('page'),alert.locator('a').tap()]);
  watch(join);
  await join.waitForSelector('#roomCode:visible');
  assert.equal(await join.inputValue('#roomCode'),await host.innerText('#codeText'));
  await join.waitForSelector('#profile[data-pending]');
  assert.equal(await join.isVisible('#pm-notice'),false);
  await join.tap('#joinRoom button');
  for(let i=0;i<7;i++){
    const p=i%2?join:host;
    await p.locator('#connection',{hasText:'Your turn'}).waitFor();
    await act(p,'#board [aria-label^="Column '+(1+i%2)+',"]');
  }
  for(const p of [host,join]){
    await p.waitForSelector('#table.finished');
    await act(p,'#profile');
    await p.locator('.pm-row b',{hasText:p===host?'Win':'Loss'}).waitFor();
    await menu(p,'ranks');
    await p.getByText('1 win',{exact:true}).waitFor();
    await menu(p,'all');
    await p.waitForSelector('[data-do=all].pm-on');
    await p.getByText('1 win',{exact:true}).waitFor();
  }
  if(release){
    assert.equal(sdkLoads,2);
    await menu(host,'profile');
    await menu(host,'settings');
    await menu(host,'googleUnlink');
    await host.fill('.pm [name=password]','Test account in memory');
    await act(host,'form[data-action=googleUnlink] .pm-main');
    await host.waitForSelector('.pm-stats');
    await menu(host,'settings');
    await host.waitForSelector('[data-do=googleLink]');
    await guest.bringToFront();
    await act(guest,'#profile');
    await menu(guest,'settings');
    await menu(guest,'deletePage');
    await menu(guest,'verifyDelete');
    await act(guest,'#fixture-google');
    await menu(guest,'confirmGoogleDelete');
    await guest.waitForSelector('form[data-action=login]');
    console.log('Simulated Google registration, linking, repeat login, unlink and confirmed deletion passed.');
  }
  assert.deepEqual(errors,[]);
  console.log('Automatic popups, monkey audio, mute, reduced motion, draft preservation and duplicate suppression passed.');
  console.log('Desktop and touch players registered, connected, opened an invitation, played a full match and checked both rankings.');
}finally{
  await browser?.close();
  if(server && server.exitCode===null){
    const done=once(server,'exit');
    server.kill();
    await done;
  }
  rmSync(home,{recursive:true,force:true});
}
