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

Use Ubuntu Server, DHCP and the default mirror. For guided storage confirm **only the new 80 GB virtual disk** is selected. Use hostname `playingmonkey-server`, username `pmadmin` and a unique password. Select **Install OpenSSH server**. No extra server snaps are needed during installation. If prompted, remove the ISO from **Devices → Optical Drives**, then reboot.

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
ssh -o HostKeyAlgorithms=ssh-ed25519 -o ExitOnForwardFailure=yes -p 2223 -L 127.0.0.1:3030:127.0.0.1:3000 pmadmin@127.0.0.1
```

Only accept a first connection if the host fingerprint matches the Ubuntu console. If it differs, stop and check the forwarding rule and VM. Enter your password in the terminal only. The guest's NAT address (often 10.0.2.15) is not needed here.

## Test the current arcade

In the new Ubuntu SSH session, use the Node.js 24 LTS snap on a standard Ubuntu Server installation with snapd. The remaining commands run as your regular account.

```bash
sudo snap install node --classic --channel=24/stable
export PATH="/snap/bin:$PATH"
node --version
git clone --depth 1 --branch main https://github.com/Mak1003/games.git "$HOME/playingmonkey"
cd "$HOME/playingmonkey"
npm ci
npm run build
npm test
npm run test:rooms
npm start
```

Open [the private arcade](http://127.0.0.1:3030/) on Windows. Test Chess or Four in a Row in two separate browser profiles using the invite link. Both profiles must be on this Windows PC for this test. Stop with Ctrl+C and then `exit` when finished.

The preview uses the repository's local server. It runs while the process is open and stores rooms in memory. A restart clears those rooms. Keep this server private. Before any public migration, prepare persistent storage, service startup, HTTPS, rate limits, backups and recovery tests. No changes to the live website are part of this setup.
