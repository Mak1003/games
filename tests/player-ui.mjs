import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';

const server=spawn(process.execPath,['scripts/local.mjs','--players'],{
  env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
let browser;
try{
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)});
  const base=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)});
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
    await p.addInitScript(()=>{
      window.calls=0;
      const original=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        if(this.buffer?.duration>.8 && this.buffer?.duration<1.2)window.calls++;
        return original.apply(this,args);
      };
    });
    await p.goto(base+'/games/four-in-a-row/');
    await act(p,'#profile');
    await menu(p,'local');
    await p.getByText('Saved in this browser').waitFor();
    await act(p,'#modal .close');
    await act(p,'#profile');
    await menu(p,'register');
    await p.fill('.pm [name=name]',p===host?'Lime_One':'Player_Two');
    await p.fill('.pm [name=password]','Test account in memory');
    await act(p,'.pm [value="2"]');
    await act(p,'form[data-action=register] button');
    await p.waitForSelector('.pm-stats');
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
  assert.deepEqual(errors,[]);
  console.log('Automatic popups, monkey audio, mute, reduced motion, draft preservation and duplicate suppression passed.');
  console.log('Desktop and touch players registered, connected, opened an invitation, played a full match and checked both rankings.');
}finally{
  await browser?.close();
  server.kill();
}
