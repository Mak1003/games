import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';
import {phoneGateway} from './phone-gateway.mjs';
import {checkLogin} from './phone-ready.mjs';

if (!process.stdout.isTTY || !process.stdin.isTTY || !process.argv[2])
  throw Error('Use the interactive phone-test.sh launcher in your Ubuntu terminal.');

const session = {password:randomBytes(15).toString('base64url'),marker:randomBytes(16).toString('hex')};
const controller = new AbortController();
const gateway = phoneGateway(session);
gateway.listen(0,'127.0.0.1');
await once(gateway,'listening');
const tunnel = spawn(process.argv[2], ['tunnel','--no-autoupdate','--metrics','127.0.0.1:0',
  '--url','http://127.0.0.1:'+gateway.address().port], {
  stdio:['ignore','ignore','pipe'], env:{HOME:process.env.HOME,PATH:process.env.PATH}
});
let stopped = false;
function stop(reason,failed=false) {
  if (stopped) return;
  stopped = true;
  controller.abort();
  session.host = undefined;
  gateway.close();
  gateway.closeAllConnections();
  if (tunnel.exitCode === null && !tunnel.signalCode) {
    tunnel.kill();
    setTimeout(()=>tunnel.kill('SIGKILL'),5000).unref();
  }
  console.log(reason);
  if (failed) process.exitCode = 1;
}
for (const signal of ['SIGINT','SIGTERM','SIGHUP']) process.on(signal,()=>stop('Phone test stopped.'));
tunnel.on('error',()=>stop('Could not run cloudflared.',true));
tunnel.on('exit',()=>stop('Tunnel closed. Check the VM internet connection and try again.',true));
const startup = setTimeout(()=>stop('No test URL received within 60 seconds.',true),60000);
startup.unref();
setTimeout(()=>stop('30-minute phone test ended.'),30*60*1000).unref();
async function waitForLogin(host) {
  console.log('Checking DNS and the HTTPS login. This may take up to two minutes.');
  const deadline = Date.now()+120000;
  let nextReport = 0;
  let issue;
  while (!stopped && Date.now()<deadline) {
    issue = await checkLogin(host,session.marker,controller.signal);
    if (stopped) return;
    if (!issue) {
      console.log('HTTPS login verified. Open on both devices → https://'+host+'/');
      console.log('Username → tester\nTemporary password → '+session.password);
      console.log('Keep these private. Ctrl+C stops the test.');
      return;
    }
    if (Date.now()>=nextReport) {
      console.log('Waiting → '+issue);
      nextReport = Date.now()+15000;
    }
    await delay(5000,undefined,{signal:controller.signal});
  }
  if (!stopped) stop('Phone test stopped. Last check → '+issue,true);
}
createInterface({input:tunnel.stderr}).on('line',line=>{
  const host = line.match(/https:\/\/([a-z0-9-]+\.trycloudflare\.com)(?=[\s/]|$)/)?.[1];
  if (stopped || session.host || !host) return;
  clearTimeout(startup);
  session.host = host;
  waitForLogin(host).catch(()=>stop('Could not check the temporary login.',true));
});
