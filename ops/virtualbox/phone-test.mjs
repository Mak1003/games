import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {phoneGateway} from './phone-gateway.mjs';

if (!process.stdout.isTTY || !process.stdin.isTTY || !process.argv[2])
  throw Error('Use the interactive phone-test.sh launcher in your Ubuntu terminal.');

const session = {password:randomBytes(15).toString('base64url')};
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
createInterface({input:tunnel.stderr}).on('line',line=>{
  const host = line.match(/https:\/\/([a-z0-9-]+\.trycloudflare\.com)(?=[\s/]|$)/)?.[1];
  if (stopped || session.host || !host) return;
  clearTimeout(startup);
  session.host = host;
  console.log('Open on both devices → https://'+host+'/');
  console.log('Username → tester\nTemporary password → '+session.password);
  console.log('Keep these private. Allow a few seconds for connection. Ctrl+C stops the test.');
});
