import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';
import {phoneGateway} from './phone-gateway.mjs';
import {checkLogin,checkPublicDNS} from './phone-ready.mjs';
import {relayArgs,relayHost} from './phone-relay.mjs';

if (!process.stdout.isTTY || !process.stdin.isTTY || !process.argv[2])
  throw Error('Use the interactive phone-test.sh launcher in your Ubuntu terminal.');

const session = {password:randomBytes(15).toString('base64url'),marker:randomBytes(16).toString('hex')};
const controller = new AbortController();
const gateway = phoneGateway(session);
gateway.listen(0,'127.0.0.1');
await once(gateway,'listening');
const relay = process.argv[2] === '--relay';
const provider = relay ? 'localhost.run' : 'Cloudflare';
const port = gateway.address().port;
const args = relay ? relayArgs(port) : ['tunnel','--no-autoupdate','--metrics','127.0.0.1:0',
  '--url','http://127.0.0.1:'+port];
const tunnel = spawn(relay ? '/usr/bin/ssh' : process.argv[2], args, {
  stdio:['ignore',relay ? 'pipe' : 'ignore','pipe'], env:{HOME:process.env.HOME,PATH:process.env.PATH}
});
let stopped = false, registered = false, checking = false;
let connectionIssue = 'No tunnel registration received';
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
tunnel.on('error',()=>stop('Could not start '+provider+' client.',true));
tunnel.on('close',()=>stop(registered ? provider+' tunnel closed.' : 'Startup failed → '+connectionIssue,true));
const startup = setTimeout(()=>stop(provider+' startup timed out → '+connectionIssue,true),90000);
startup.unref();
setTimeout(()=>stop('30-minute phone test ended.'),30*60*1000).unref();
async function waitForLogin(host) {
  console.log('Checking DNS and the HTTPS login. This may take up to two minutes.');
  // Avoid caching a negative answer while the new hostname is being published.
  await delay(5000,undefined,{signal:controller.signal});
  const deadline = Date.now()+120000;
  let nextReport = 0;
  let issue;
  while (!stopped && Date.now()<deadline) {
    issue = await checkLogin(host,session.marker,controller.signal);
    if (stopped) return;
    if (!relay && issue?.startsWith('DNS lookup failed')) {
      issue = await checkPublicDNS(host,session.marker,controller.signal);
      if (stopped) return;
      if (!issue) console.log('VM DNS failed. Verified using Cloudflare DNS for this check only.');
    }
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
    await delay(10000,undefined,{signal:controller.signal});
  }
  if (!stopped) stop('Phone test stopped. Last check → '+issue,true);
}
function readStatus(line) {
  if (relay && !stopped) {
    const host = relayHost(line);
    if (checking && host && host !== session.host) return stop('Temporary domain rotated. Start a fresh phone test.');
    if (/host key verification failed|host identification has changed/i.test(line))
      connectionIssue = 'SSH host key mismatch. Keep verification enabled.';
    else if (/could not resolve hostname/i.test(line))
      connectionIssue = 'VM DNS could not find localhost.run';
    else if (/connection timed out|connection refused|network is unreachable/i.test(line))
      connectionIssue = 'Outbound SSH to localhost.run was unavailable';
    else if (/permission denied|remote port forwarding failed/i.test(line))
      connectionIssue = 'The relay refused the guest tunnel';
    if (!host || checking) return;
    session.host = host;
    registered = true;
  }
  if (stopped || checking) return;
  if (!relay) readCloudflareStatus(line);
  if (!session.host || !registered) return;
  checking = true;
  clearTimeout(startup);
  console.log(provider+' tunnel connected.');
  waitForLogin(session.host).catch(()=>stop('Could not check the temporary login.',true));
}
function readCloudflareStatus(line) {
  // cloudflared announces the URL before it attempts to connect to the edge.
  // Keep raw logs private and only print known connection states.
  if (/Registered tunnel connection/i.test(line)) registered = true;
  if (/no such host|failed to resolve|DNS lookup failed/i.test(line))
    connectionIssue = 'The connector could not resolve a Cloudflare service';
  else if (/failed to dial|unable to establish connection|timeout: no recent network activity/i.test(line))
    connectionIssue = 'The connector could not reach the Cloudflare network';
  else if (/status (429|5\d\d)\b/.test(line))
    connectionIssue = 'Cloudflare rate limit or service error';
  const host = line.match(/https:\/\/([a-z0-9-]+\.trycloudflare\.com)(?=[\s/]|$)/)?.[1];
  if (host && host !== 'api.trycloudflare.com' && !session.host) {
    session.host = host;
    console.log('Address assigned. Waiting for Cloudflare to connect.');
  }
}
createInterface({input:tunnel.stderr}).on('line',readStatus);
if (relay) createInterface({input:tunnel.stdout}).on('line',readStatus);
