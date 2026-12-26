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
    await act(p,'.pm-opt input');
    await act(p,'form[data-action=profile] button');
    await p.waitForSelector('.pm-stats');
    assert.ok(await p.evaluate(()=>document.querySelector('#modal').scrollWidth<=document.querySelector('#modal').clientWidth));
    await menu(p,'friends');
    await p.waitForSelector('.pm-add');
  }
  await host.fill('.pm-add input','Player_Two');
  await host.press('.pm-add input','Enter');
  await host.getByText('Request sent.').waitFor();
  await guest.getByText('Refresh',{exact:true}).tap();
  await menu(guest,'accept');
  await guest.getByText('Remove',{exact:true}).waitFor();
  await host.click('#modal .close');
  await host.click('.choices button:last-child');
  await host.click('#createRoom');
  await host.click('#pm-invite');
  await menu(host,'invite');
  await host.getByText('Invitation sent to Player_Two.').waitFor();
  await host.click('#modal .close');
  await guest.getByText('Refresh',{exact:true}).tap();
  const [join]=await Promise.all([guest.context().waitForEvent('page'),guest.locator('a.pm-main').tap()]);
  watch(join);
  await join.waitForSelector('#roomCode:visible');
  assert.equal(await join.inputValue('#roomCode'),await host.innerText('#codeText'));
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
  console.log('Desktop and touch players registered, connected, opened an invitation, played a full match and checked both rankings.');
}finally{
  await browser?.close();
  server.kill();
}
