# PlayingMonkey on Ubuntu

## Private rehearsal

Use the normal Ubuntu login with Node 24, Git, curl, systemd user services and linger enabled. Leave VirtualBox in NAT mode. Keep the Windows SSH forward bound to 127.0.0.1. No new router, firewall or VirtualBox ports are needed. Keep the private Nginx proxy, player pilot and Netlify test site separate.

From the Ubuntu SSH prompt, run the clone once.

```bash
git clone -b server/production --single-branch https://github.com/Mak1003/games.git ~/playingmonkey-production
cd ~/playingmonkey-production
bash ops/production/install.sh install
```

The installer tests an isolated copy, builds the committed release for https://playingmonkey.in and enables a user service and backup timer. It doesn't open a public route. The service loads the static site into memory and accepts guest room requests at /api/rooms. The pilot account API and site ads are disabled. The production build sets the public GA4 measurement ID in build.sh. Google Analytics loads only after opt-in. Visitors can withdraw consent at /privacy/#analytics, and Global Privacy Control blocks collection. Keep private credentials outside the checkout and site directory.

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

The installer switches releases under ~/.local/share/playingmonkey-prod and checks the service and backup. It tries to return to the last code if a new release fails. For a manual code rollback after a successful update, run `bash ops/production/install.sh rollback`. Both releases use the same guest database. After launch, deploying a release restarts the public service.

Guest state lives in ~/.local/state/playingmonkey-prod. The database is separate from the private rooms and player pilot. Review unexpired abuse reports privately using `node scripts/reports.mjs --production`. The half-hourly job verifies SQLite copies in ~/.local/state/playingmonkey-prod-backups and removes copies aged three hours or more on the next run. They share the virtual disk and cannot protect against losing that disk.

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
