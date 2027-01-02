# PlayingMonkey on Ubuntu

## Private rehearsal

Use the normal Ubuntu login with Node 24, Git, curl, systemd user services and linger enabled. Leave VirtualBox in NAT mode. Keep the Windows SSH forward bound to 127.0.0.1. No new router, firewall or VirtualBox ports are needed. Keep the private Nginx proxy, player pilot and Netlify test site separate.

From the Ubuntu SSH prompt, run the clone once.

```bash
git clone -b server/production --single-branch https://github.com/Mak1003/games.git ~/playingmonkey-production
cd ~/playingmonkey-production
bash ops/production/install.sh install
```

The installer tests an isolated copy, builds the committed release for https://playingmonkey.in and enables a user service and backup timer. It doesn't open a public route. The service loads the static site into memory and accepts guest and signed-in room requests at /api/rooms. Phase 3C enables /api/players. Ads stay disabled. The production build sets the public GA4 measurement ID in build.sh. Google Analytics loads only after opt-in. Visitors can withdraw consent at /privacy/#analytics, and Global Privacy Control blocks collection. Keep private credentials outside the checkout and site directory.

Run these checks after reboot. The Host header is required.

```bash
cd ~/playingmonkey-production
bash ops/production/install.sh status
ss -ltn 'sport = :8181'
curl --noproxy '*' -I -H 'Host: playingmonkey.in' http://127.0.0.1:8181/
journalctl --user -u playingmonkey-prod -u playingmonkey-prod-backup -n 20 --no-pager
```

Only 127.0.0.1 should listen on 8181. Ubuntu starts the app when the VM boots. For automatic start after a Windows reboot, open Task Scheduler as the Windows account that owns the VM. Create a task triggered at startup with a 60-second delay. Select **Run whether user is logged on or not**. Choose the installed VBoxManage.exe as the program. For arguments use `startvm "YOUR_VM_NAME" --type headless` with the exact VM name from VirtualBox Manager. Enter any required Windows credentials only into Windows. Test after a clean shutdown of Ubuntu and a Windows restart. Check sleep and power settings for unattended operation. This task is optional and separate from the Ubuntu installer.

## Updates and rollback

```bash
cd ~/playingmonkey-production
git pull --ff-only && bash ops/production/install.sh install
```

The installer switches releases under ~/.local/share/playingmonkey-prod and checks the service and backup. It tries to return to the last code if a new release fails. For a manual code rollback after a successful update, run `bash ops/production/install.sh rollback`. Both releases use the same production database. After launch, deploying a release restarts the public service.

Room and account data live in ~/.local/state/playingmonkey-prod. The database is separate from the private rooms and player pilot. Review unexpired abuse reports privately using `node scripts/reports.mjs --production`. The half-hourly job verifies SQLite copies in ~/.local/state/playingmonkey-prod-backups and removes copies aged three hours or more on the next run. They share the virtual disk and cannot protect against losing that disk.

For a real recovery, stop public access first. Stop the backup timer, backup service and origin. Check the timestamp of the chosen backup and its SQLite integrity. Move the current database and any matching journal, WAL and SHM files into a private recovery directory. Install the verified copy as rooms.sqlite with mode 600, start the origin, run the status checks after restarting the backup timer and confirm the recovered state before resuming traffic. Remove temporary copies securely within the retention period. To practice on disposable data use `node tests/selfhost.mjs`.

## Prepare the named tunnel after domain activation

Wait for GoDaddy to clear the .IN hold, confirm Cloudflare's assigned nameservers at the registrar and wait for the zone and edge certificate to become active. Review existing DNS records and DNSSEC before switching authority. Use the [official Cloudflare package](https://pkg.cloudflare.com/) in /usr/bin or /usr/local/bin. Keep cloudflared updated through its package manager.

Run as the same Ubuntu user. Skip creation if a dedicated named tunnel already exists. Only authorize playingmonkey.in. Keep the login URL, cert.pem and tunnel JSON private.

```bash
cloudflared tunnel login
cloudflared tunnel create playingmonkey-prod
cloudflared tunnel list
# Replace UUID below with the identifier for playingmonkey-prod.
bash ops/production/tunnel.sh UUID --check
bash ops/production/tunnel.sh UUID
```

The helper validates local ingress and prepares a disabled service. Only the apex and www point to port 8181. Other hosts receive 404. Keep the original host header and Cloudflare's CF-Connecting-IP header. Never expose the loopback service directly. The rate limits assume a trusted local proxy. Move the account-wide cert.pem to secure storage off the VM after provisioning if it is no longer needed for management.

## Public launch only

The following commands publish the site. Run only after approving launch, confirming the DNS names are unused, enabling Always Use HTTPS and checking the VM reboot and backups. Disable caching for /api/* and avoid HTML rewriting or script optimization that changes the games. Keep any unrelated email and verification records intact.

```bash
cloudflared tunnel route dns playingmonkey-prod playingmonkey.in
cloudflared tunnel route dns playingmonkey-prod www.playingmonkey.in
systemctl --user enable --now playingmonkey-tunnel.service
SITE_URL=https://playingmonkey.in SUPPORT_EMAIL=mak.services2002@gmail.com node tests/hosted.cjs
```

Check www redirects to the apex. On mobile data and a separate browser, join an invitation, play a move, refresh and verify chat. Submit the new sitemap only after successful checks. To close the tunnel, use `systemctl --user disable --now playingmonkey-tunnel.service`. Remove only its two DNS records if retiring the route and purge cached public content if necessary.

## Phase 3A reliability

The room and account database and all backups stay on the VM. There is no Google Drive integration, remote backup account or upload job. Local copies can help after database corruption but share the virtual disk's failure risk. Treat both the live database and backups as private. Never attach them to a GitHub issue.

After installing the server release, run these commands as the Ubuntu operator.

```bash
cd ~/playingmonkey-production
node ops/production/monitor.mjs
node ops/production/edge-check.mjs
journalctl --user -u playingmonkey-monitor.service -n 12 --no-pager
```

The private systemd timer checks the application and tunnel processes, local readiness, backup timer, most recent local backup and VM resources every five minutes. It logs warnings in the user journal for these conditions.

- Five-minute load at or above the number of available CPUs.
- Available memory under 10% or disk space below the larger of 10% and 1 GiB.
- Missing backup, future timestamp, age over 50 minutes, readable by other users or failure of SQLite quick_check.

These are local warnings. They do not send logs, room data or resource metrics to GitHub. To investigate a warning, check the journal for playingmonkey-prod, playingmonkey-tunnel and playingmonkey-prod-backup. Run `systemctl --user start playingmonkey-prod-backup.service` to make a new verified copy if the live database is healthy. A rollback to a release from before Phase 3A disables the monitoring timer.

### Public checks

The [GitHub Actions workflow](https://github.com/Mak1003/games/actions/workflows/uptime.yml) lives on main. It checks the homepage and /healthz over HTTPS roughly every ten minutes. The endpoint makes a read-only SQLite query. It returns a generic 503 on failure and exposes no private details. For pre-3A servers returning 404, the workflow checks the guest API without opening rooms. Each run retries twice before failing. A successful run does not prove every game works.

In [GitHub notification settings](https://github.com/settings/notifications), enable Actions email notifications for the account associated with the schedule. Select failed workflow runs only. Check the verified destination email and confirm the schedule is running on the Actions page. GitHub may delay or skip jobs and can disable scheduled runs on public repositories after 60 days without activity. A disabled schedule cannot report an outage.

The read-only edge check tests HTTPS redirection, www forwarding, the Cloudflare response, browser security headers and cache behavior. In Cloudflare keep Always Use HTTPS enabled and bypass the cache for /healthz and /api/* if custom cache rules are in use. Keep the tunnel on loopback and never expose service ports directly. The origin sets a one-day Strict-Transport-Security policy without preload or subdomain coverage. The installer leaves account-level Cloudflare settings unchanged.

## Phase 3B mobile play

The screen button keeps the current canvas, embedded frame or game board mounted during rotation. If native fullscreen is unavailable, the game fills the browser viewport. Use the × control or Escape to leave this view. OpenFront still opens separately. Embedded game hosts control their own gameplay and are contacted only on launch.

In portrait on touch devices, eleven directional mini games show thumb controls during play. Nine turn-based mini games stop scheduling frames between actions once effects finish. Continuous games retain their existing 60 Hz simulation. To try the changes, turn a phone sideways during Sky Hop, check the Ludo board alongside its controls and use the direction buttons in Tile Forge.

The production server precompresses eligible public HTML, JavaScript, CSS, SVG, XML, text, JSON and WebAssembly files at startup. Clients that advertise gzip get that representation when smaller. Health and room responses remain private and uncached.

For a local regression run, use Node 24, Playwright and Chromium. Run `npm run build` and `npm test` in a development checkout. With `npm start` running in a separate terminal, run `npm run test:mobile` and `npm run test:browser`. The mobile suite uses a placeholder external frame. Run `npm run test:reconnect` separately for the disposable SQLite test. It simulates a phone losing its connection while a second player moves. Only a sync is sent when the connection returns. A closed or expired room cannot be restored.

The normal server installer runs `node tests/selfhost.mjs` before switching releases. After installing, verify `node ops/production/monitor.mjs` and `node ops/production/edge-check.mjs`. If needed, the previous release is available with `bash ops/production/install.sh rollback`.

## Phase 3C player accounts

Installing this release on the connected VM makes registration available through the existing Cloudflare tunnel. Check the privacy notice and contact address before installing. Guest play stays available. Only the self-hosted build sets `PLAYERS_ENABLED=true` for https://playingmonkey.in. The local pilot and Netlify do not share production accounts.

- The server adds account tables to `~/.local/state/playingmonkey-prod/rooms.sqlite`. Existing guest rooms keep their usual expiry. A secure, HTTP-only, same-site cookie identifies a signed-in browser for up to seven days. Passwords use salted scrypt hashes. Password accounts do not require email or support password resets.
- Players can decline requests, remove friends and turn off new requests in Edit profile. The list holds up to 100 connections including pending requests. Invitations are for accepted friends and last up to 15 minutes. Room codes can be forwarded. Keep them private.
- Open Edit profile to join the rankings. Only completed games between distinct signed-in accounts with no withdrawals count. The weekly list starts on Monday at 00:00 UTC. Browser scores and favorites remain on the device.
- Keep /api/* uncached. The server uses the Cloudflare client address for one-minute limits. Shared networks share those limits. The app also limits simultaneous password checks to two. Review abuse reports privately, and never ask for passwords, session tokens, or copies of a player’s cookies.
- The local backup job retains account data and match results, removes login sessions and invitations from the copy and verifies integrity. Sign in again after recovery. A restore can bring back accounts deleted since the snapshot. Review recent deletion requests before reopening access. Loss of the VM disk can still lose all accounts.
- Rolling back to 3B hides the account features and leaves the added tables in place. That release does not enforce account ownership of seats or strip sessions from backups. If account access must be suspended, pause public traffic before rollback and review backups and stale sessions before bringing accounts back.

The installer runs `node tests/players.mjs` and `node tests/selfhost.mjs` on disposable data before switching. For browser checks on a development machine with Node 24, Bash, Playwright and Chrome or Chromium installed, run `node tests/player-ui.mjs --production`. The browser routes requests to a disposable local copy. This never needs your credentials.

After installation, run `node ops/production/monitor.mjs` and `node ops/production/edge-check.mjs`. Expect `OK players` with the new release. The older release has no player API, so use the active release’s checks if you roll back. Use two separate browser profiles to verify the invitation sound, match and rankings on your phone and desktop. Delete any test accounts via Edit profile.

## Phase 3D.1 Google sign-in

Guest play and password sign-in stay available. Google login is enabled only on the self-hosted origin. The public Web client ID lives in `ops/production/google-client-id`. Keep client secrets out of the repository and the VM. The installer uses npm to install the locked JOSE dependency in the staged release before running tests. The running server needs outbound HTTPS to www.googleapis.com for the signing keys.

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients) open the Web application that matches the public ID. Set the authorized JavaScript origin to `https://playingmonkey.in`. The button uses a popup and a JavaScript callback. No redirect URI is needed for this flow.
2. Check your app name, support email, homepage, privacy and terms links in Branding. Check Audience and test with an eligible account. Use External and publish when ready for public users. Keep Drive permission separate from sign-in. No Gmail access is needed.
3. Follow the normal install procedure. Run `node ops/production/edge-check.mjs`. Look for `OK players`, `OK googleStart` and `OK googleKeys`. These check the published login code, sign-in challenge and secure cookie, and access to Google’s public signing keys from the machine running the command. Run it on the VM to check its network and clock. A real account test is still needed to confirm the Google popup and the saved player session.
4. For an existing player, sign in with the password, then choose **Edit profile → Link Google**. Confirm the password, select Google and sign out. Select **Sign in with Google** and confirm that the same nickname, friends and results return. Unlink with the password in Edit profile. Unlinking signs out other sessions.
5. A new Google user picks a nickname and avatar. No account is created until they confirm. Only one Google account can link to a given player and vice versa. A Google-only player needs access to Google to sign in or confirm deletion. Rolling back to Phase 3C hides this option until a compatible release is restored.

Google's client loads only after the player selects it. The server verifies the signed identity, issuer, audience, timestamps and single-use nonce. It saves a hash of the Google subject ID in SQLite. Existing backups include these links. Sign-in challenges expire in five minutes and stay in memory. Keep /api/* uncached. Avoid logging request bodies or cookies.

To run isolated tests on a development machine with Node 24, use `npm ci --prefix ops/production --ignore-scripts`, `node tests/google.mjs` and `node tests/selfhost.mjs`. With the root development dependencies and Chromium installed, `node tests/player-ui.mjs --production` also tests registration, account linking, unlinking and deletion with a simulated identity provider and disposable database.

## Phase 3D.2 Google Drive saves

Use the same Google Cloud project and web client as Phase 3D.1.

1. [Enable the Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com). Under [Google Auth Platform → Data Access](https://console.cloud.google.com/auth/scopes) add `https://www.googleapis.com/auth/drive.appdata` and keep `openid`. Save changes. Avoid full Drive or Gmail permissions. If the app is in Testing, add the test accounts under Audience.
2. Check the authorized JavaScript origin is `https://playingmonkey.in`. Keep the same web client. The OAuth popup needs no client secret, redirect handler or refresh token. The VM needs outbound HTTPS to openidconnect.googleapis.com and www.googleapis.com. Keep request bodies and authorization headers out of logs.
3. Install using the normal production procedure. In the edge check, `OK cloudSaves` confirms both published scripts and the privacy notice. Sign in to a linked player. Choose **Profile → Google Drive**. On the first device, optionally include existing browser progress. Connect the linked account. Wait for **Synced at**. Change a favorite and finish a solo level. Check **Sync now** before closing the tab.
4. On a second device, sign in to the same player and connect Drive without importing shared browser data. Verify the favorite and level. Remove a favorite and use Sync now on both devices. Test denial and Pause sync. Use a disposable player for deletion checks.
5. Sync runs after changes, when returning to the tab and every 90 seconds while visible. Browser copies survive loss of connectivity. Reconnect after sign-out, access expiry (up to an hour) or restart. A player can pause the current session or explicitly delete the Drive copy and stop all active grants for that player. Clear site data separately for local removal.

The server serializes sync by linked Google identity in one process. A separate local player slot isolates cloud progress from guest storage. The compressed file in appDataFolder holds the allowlisted solo records and favorite change times. Local play counts, third-party games and server-verified multiplayer records are independent. A duplicate, invalid or unsupported save stops sync for inspection. Existing SQLite backups cover the same account and match data as before.

The installer runs `node tests/drive.mjs` using disposable identities and a fake Drive. The browser suite `node tests/player-ui.mjs --production` tests a simulated popup. Only a live two-device test confirms the Google project settings.
