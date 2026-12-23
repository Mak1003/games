# PlayingMonkey on Windows 11 and VirtualBox

This sets up a **private test server** from a fresh Ubuntu Server 24.04 LTS amd64 ISO. The Windows host reaches the guest over SSH. The public arcade, domain, analytics and live rooms remain on Netlify. No router port forwarding or public SSH is needed.

## Retire a disposable VM

Only do this if you are replacing an old test VM you no longer need. Inside the old VM, check `hostnamectl` against the machine you intend to retire. Power it down with `sudo poweroff` and wait for **Powered Off**. In VirtualBox Manager, check the VM and attached disk, right-click the old VM, select **Remove**, then **Delete all files**. This permanently removes its disks and snapshots. Keep your Ubuntu installer ISO outside the old VM folder.

## Create the VM

1. On Windows, install [Oracle VirtualBox 7](https://www.virtualbox.org/wiki/Downloads) if needed. Reuse a verified [Ubuntu Server 24.04 LTS amd64 ISO](https://releases.ubuntu.com/24.04/). Check the downloaded file against Ubuntu's SHA256SUMS using `Get-FileHash -Algorithm SHA256 -Path 'C:\path\to\your.iso'`.
2. Download [New-PlayingMonkeyVM.ps1](New-PlayingMonkeyVM.ps1) using GitHub's **Download raw file** button. Review it and open PowerShell in its folder. This script uses the default VirtualBox installation location or VBoxManage on PATH. It never removes a machine.
3. Run `.\New-PlayingMonkeyVM.ps1` and choose the ISO. For a dry run use `.\New-PlayingMonkeyVM.ps1 -WhatIf`. If needed, use `-BaseFolder 'D:\VirtualBox VMs'` or `-SshPort 2224` and adjust later commands accordingly. If your Windows policy blocks scripts, use the manual steps below.

### Manual alternative

In VirtualBox Manager click **New**. Choose **PlayingMonkey-Server**, Ubuntu (64-bit), the server ISO and **Skip Unattended Installation**. Give it 4096 MB RAM, four virtual processors and a new dynamically allocated 80 GB VDI. Leave **Pre-allocate Full Size** off. Do not attach any existing disk.

In **Settings → Network → Adapter 1** choose **NAT**, then open **Port Forwarding** and add this rule. Leave Guest IP blank.

| Name | Protocol | Host IP | Host Port | Guest IP | Guest Port |
| --- | --- | --- | --- | --- | --- |
| ssh | TCP | 127.0.0.1 | 2223 | | 22 |

Start the VM. If you used the script, the VM should already be running. If a command failed after registration, inspect the VM before continuing. The script stops if a VM or folder with this name already exists.

## Install Ubuntu

Use Ubuntu Server, DHCP and the default mirror. For guided storage confirm **only the new 80 GB virtual disk** is selected. Use hostname `playingmonkey-server`, username `mak` and a unique password. Select **Install OpenSSH server**. No extra server snaps are needed during installation. If prompted, remove the ISO from **Devices → Optical Drives**, then reboot.

Log in at the **VirtualBox console** and run these commands. The SSH host keys are created inside this VM. Never copy a private host key outside it.

```bash
hostnamectl
sudo apt update
sudo apt install -y openssh-server ufw git curl
sudo apt upgrade -y
sudo ssh-keygen -A
sudo systemctl enable --now ssh
sudo ufw allow OpenSSH
sudo ufw enable
sudo ufw status
sudo ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
```

Keep the displayed SHA256 fingerprint for comparison. If Ubuntu requests a reboot, run `sudo reboot` and wait for it to finish.

## Connect from Windows

In **Windows PowerShell** run the following. Keep the window open for the private website tunnel.

```powershell
ssh -o HostKeyAlgorithms=ssh-ed25519 -o ExitOnForwardFailure=yes -p 2223 -L 127.0.0.1:3030:127.0.0.1:3000 mak@127.0.0.1
```

Only accept a first connection if the host fingerprint matches the Ubuntu console. If it differs, stop and check the forwarding rule and VM. Enter your password in the terminal only. The guest's NAT address (often 10.0.2.15) is not needed here.

## Install the private arcade as a user service

In the new Ubuntu SSH session, use the Node.js 24 LTS snap on a standard Ubuntu Server installation with snapd. The remaining commands run as your regular account.

```bash
sudo snap install node --classic --channel=24/stable
export PATH="/snap/bin:$PATH"
node --version
git clone --depth 1 --branch server/virtualbox https://github.com/Mak1003/games.git "$HOME/playingmonkey"
cd "$HOME/playingmonkey"
bash ops/virtualbox/setup.sh
```

Proceed once the script reports that PlayingMonkey is running. It installs locked dependencies, builds the site, runs the tests, verifies the unit and starts a user service. Run the following to start your user services automatically when Ubuntu boots and keep them running after logout.

```bash
sudo loginctl enable-linger "$(whoami)"
loginctl show-user "$(whoami)" -p Linger
systemctl --user is-enabled playingmonkey
systemctl --user is-active playingmonkey
```

Expect `Linger=yes`, `enabled` and `active`. Ubuntu must be running. Windows does not start the VirtualBox VM automatically with these steps.

### Reach the server after SSH key setup

In a separate Windows PowerShell window, use your own SSH key filename and Ubuntu user. Leave this window open. A silent terminal after the key passphrase is normal.

```powershell
ssh -N -i "$HOME\.ssh\playingmonkey" -o IdentitiesOnly=yes -o ExitOnForwardFailure=yes -p 2223 -L 127.0.0.1:3030:127.0.0.1:3000 mak@127.0.0.1
```

If the earlier SSH connection already forwards port 3030, use that connection instead. Open [the private arcade](http://127.0.0.1:3030/) on Windows. Test Chess or Four in a Row in two separate browser profiles using the invite link. Both profiles must be on this Windows PC. During a match, run `systemctl --user restart playingmonkey` in Ubuntu, then refresh the same tabs to check recovery. Ctrl+C in the tunnel window closes private access from Windows. The service keeps running.

### Operations

- The service uses SQLite at `~/.local/state/playingmonkey/rooms.sqlite` outside the web root. Rooms retain their original three-hour lifetime. Expired snapshots are removed at startup and hourly. Treat the database as private. The existing `npm start` command still uses temporary in-memory rooms.
- Check errors with `journalctl --user -u playingmonkey -n 30 --no-pager`. To stop the service and disable future starts, use `systemctl --user disable --now playingmonkey`. This preserves the database.
- To update an existing checkout of this branch, run `git pull --ff-only` in `~/playingmonkey` and rerun `bash ops/virtualbox/setup.sh`. A changed service file requires manual review.
- Keep this server private. Do not forward port 3000 on your router. Public deployment still needs HTTPS, per-client rate limits, off-machine recovery planning and a review of the hosting and privacy configuration. Live Netlify rooms and accounts are separate.

## Add a private Nginx reverse proxy

This step assumes a dedicated Ubuntu 24.04 VM with no existing Nginx installation. The script checks the local arcade first and stops if it finds an unrelated Nginx configuration. It temporarily masks package startup and moves the stock site symlink aside. It installs a system service with one loopback listener on port 8088. The existing direct SSH tunnel to port 3000 remains usable.

In the Ubuntu session on the `server/virtualbox` branch, run the following as the regular SSH user. The script uses sudo for package and service administration.

```bash
cd ~/playingmonkey
git pull --ff-only
bash ops/virtualbox/setup-nginx.sh
```

Look for a successful configuration check, `HTTP/1.1 200 OK`, `Server: nginx` and a listener at `127.0.0.1:8088`. Review listeners with `sudo ss -ltnp | grep nginx`. The VM needs no additional firewall or router rules.

Open a second PowerShell window and forward an unused local port to Nginx.

```powershell
ssh -N -i "$HOME\.ssh\playingmonkey" -o IdentitiesOnly=yes -o ExitOnForwardFailure=yes -p 2223 -L 127.0.0.1:3031:127.0.0.1:8088 mak@127.0.0.1
```

Keep the tunnel running. In Windows, open [the Nginx test address](http://127.0.0.1:3031/) and start a new match in two browser profiles. The browser stores seats and preferences separately for each port. Use port 3030 to check an earlier match created there. Recover it within the original three-hour lifetime.

Nginx preserves the original Host header with the browser port for room origin checks, adds security headers and limits room requests to a sustained 120 per minute with a 12-request burst. All SSH clients share the same loopback IP. Keep this configuration private. A public proxy needs separate trusted client address handling, HTTPS, and deployment-specific origin checks.

For rollback on this dedicated VM, stop the proxy with `sudo systemctl disable --now nginx` and keep using the direct tunnel. The arcade service and its SQLite file are independent of Nginx.

## Schedule private room backups

In the Ubuntu SSH session, run as the regular user with lingering enabled.

```bash
cd ~/playingmonkey
git pull --ff-only && bash ops/virtualbox/setup-backups.sh
```

The installer runs a disposable recovery test, takes the first backup and enables a user timer for every quarter hour. Check for `First private backup verified.` and a next run time. To check the timer and the most recent run later, use the following commands.

```bash
systemctl --user list-timers --all playingmonkey-backup.timer --no-pager
journalctl --user -u playingmonkey-backup.service -n 10 --no-pager
```

A successful one-shot service becomes inactive between runs. The timer should stay active. To stop scheduling, run `systemctl --user disable --now playingmonkey-backup.timer`. Stopping the timer also stops automatic pruning.

SQLite takes a consistent copy while the VM arcade runs. Each run filters out expired rooms, reopens the copy and checks its integrity before publishing it to the owner-only directory `~/.local/state/playingmonkey-backups/`. Each run removes managed copies aged three hours or more. A missed timer runs when the user manager starts again. Copies may contain moves, seat hashes and quick chat. Keep them private. Room expiry remains three hours from creation, including after recovery.

These files protect against losing the VM's database while its disk is intact. They do not cover virtual disk loss, Netlify rooms, browser preferences or scores. With healthy scheduled runs, recovery can lose up to about 15 minutes of moves.

### Recovery

Run `node tests/virtualbox.mjs` to rehearse recovery safely. It creates a temporary home, serves a match, backs it up, simulates database loss, restores the copy and continues play. It leaves real games alone.

For a real loss, stop the timer, backup service and arcade before changing files. Keep the damaged state directory separate, including any SQLite sidecars. Choose the newest known-good `rooms-<timestamp>.sqlite` from before the loss. Copy it as `rooms.sqlite` into a fresh `~/.local/state/playingmonkey/` directory with directory mode 0700 and file mode 0600. Restart the arcade and check a still-valid room from the same browser profile and port. Restart the timer once verified. Never replace an open database. If all rooms have expired, a clean database is sufficient.

## Optional 30-minute phone test

Use this only for a test on your own devices. The VM's normal SSH and Nginx settings stay private. The following check runs locally without publishing anything.

```bash
cd ~/playingmonkey
git pull --ff-only && bash ops/virtualbox/phone-test.sh
```

To run a test over mobile data, use the Ubuntu console in VirtualBox or an interactive SSH session and run `bash ops/virtualbox/phone-test.sh --start`. Type `START` to open a [Cloudflare Quick Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/). The script downloads the pinned Ubuntu-compatible amd64 client into a temporary folder and checks its SHA256. It needs no domain, sudo, account, incoming router rule or permanent installation. If the download fails, stop and check the package version and checksum against the signed Cloudflare repository.

If Cloudflare connects but repeatedly finishes with NXDOMAIN, use the alternate [localhost.run free tunnel](https://localhost.run/docs/free-tier/) in the Ubuntu terminal.

```bash
cd ~/playingmonkey
git pull --ff-only && bash ops/virtualbox/phone-test.sh --relay
```

Type `START` to connect. This option uses the installed SSH client in guest mode with outbound TCP port 22. It does not offer personal keys, download software, modify the SSH server or change firewall rules. It forwards only the temporary password-protected gateway. The launcher checks the [published ED25519 fingerprint](https://localhost.run/docs/security/). Stop if verification fails. The free address can rotate and the session may end early.

Either option makes a temporary login page reachable on the internet. The selected provider handles HTTPS and can process test traffic. Anyone with the URL and password can use the VM arcade, including its room services. Use only test data. Keep the login and room codes private. Avoid sharing screenshots of the terminal or saving the password in your browser.

1. Leave the terminal open. Wait for **HTTPS login verified**. The launcher waits up to 90 seconds for the tunnel to connect, then checks for its own login prompt without sending the password, retrying for about two minutes. In Cloudflare mode only, if Ubuntu cannot resolve the hostname, the launcher asks Cloudflare DNS over HTTPS for the public IPv4 address of that temporary hostname. The fallback applies only to the login check and preserves the hostname and certificate verification. It leaves device DNS settings alone. If the test stops, check the last reported DNS or HTTPS error. Use the new **https** URL on both devices. Use the username `tester` and the temporary password printed on that run. If the address is still connecting, wait a few seconds and reload.
2. On the PC start a fresh online Chess or Four in a Row room. On your phone disable Wi-Fi, open the same HTTPS site, sign in and enter the room code. Both players should make moves, send quick chat and refresh to check reconnect. The local port 3031 and Netlify have separate browser storage.
3. Press Ctrl+C in the Ubuntu terminal to close access. It also stops after 30 minutes. Reload the temporary address to confirm it no longer serves the game. Your regular private service stays up. Each run creates a new URL and password.

A single waiting message can clear on the next retry. If the test stops, report only the final status line. A connector timeout occurs before the tunnel connects. Public DNS NXDOMAIN means the resolver could not find the assigned name at the time of the check. After a successful fallback the phone may still use a different resolver, so check the new address over mobile data.

The gateway checks the assigned host, forwarded HTTPS scheme, login and exact browser origin before relaying game requests to loopback Nginx. It does not pass the login or cookies to the game. Everyone shares the loopback room rate limit. This temporary setup is unsuitable for a public launch or a permanent game address. There is no change to the live Netlify site.
