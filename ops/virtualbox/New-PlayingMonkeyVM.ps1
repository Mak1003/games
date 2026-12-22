# Run in Windows PowerShell on the PC that hosts VirtualBox 7.
# Creates one separate VM and boots its installer. No existing VM is modified.
[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$Iso,
    [string]$BaseFolder = (Join-Path $HOME 'VirtualBox VMs'),
    [ValidateRange(1024,65535)][int]$SshPort = 2223
)
$ErrorActionPreference = 'Stop'
$name = 'PlayingMonkey-Server'
$manager = Join-Path $env:ProgramFiles 'Oracle\VirtualBox\VBoxManage.exe'
if (-not (Test-Path -LiteralPath $manager -PathType Leaf)) {
    $manager = (Get-Command VBoxManage.exe -CommandType Application -ErrorAction Stop).Source
}
function Invoke-PlayingMonkeyVBox {
    & $manager @args
    if ($LASTEXITCODE -ne 0) {
        throw "VirtualBox command $($args[0]) failed. Stop here and check VirtualBox Manager before retrying."
    }
}
if (-not $Iso) {
    Add-Type -AssemblyName System.Windows.Forms
    $dialog = New-Object System.Windows.Forms.OpenFileDialog
    $dialog.Title = 'Choose the Ubuntu Server 24.04 LTS amd64 ISO'
    $dialog.Filter = 'Ubuntu Server image (*.iso)|*.iso'
    try {
        if ($dialog.ShowDialog() -ne 'OK') { return }
        $Iso = $dialog.FileName
    } finally { $dialog.Dispose() }
}
$image = Get-Item -LiteralPath $Iso
if ($image.PSIsContainer -or $image.Name -notmatch '^ubuntu-24\.04(\.\d+)?-live-server-amd64\.iso$') {
    throw 'Select an official Ubuntu 24.04 LTS live-server-amd64.iso image.'
}
$base = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($BaseFolder)
$machineFolder = Join-Path $base $name
$disk = Join-Path $machineFolder "$name.vdi"
$registered = @(Invoke-PlayingMonkeyVBox list vms)
if (($registered -match '^"PlayingMonkey-Server"\s') -or (Test-Path -LiteralPath $machineFolder)) {
    throw "A VM or folder named $name already exists. Nothing was changed."
}
$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $SshPort)
try { $listener.Start() }
catch { throw "Local port $SshPort is busy or unavailable. Choose a different -SshPort." }
finally { $listener.Stop() }

Write-Host "Installer: $($image.FullName)"
Write-Host "New virtual disk: $disk (80 GiB maximum, dynamically allocated)"
Write-Host "SSH: 127.0.0.1:$SshPort on this PC to port 22 in the new VM"
if (-not $PSCmdlet.ShouldProcess($name,'Create and start a new VirtualBox VM with 4 CPUs and 4096 MiB RAM')) { return }

Invoke-PlayingMonkeyVBox createvm --name $name --basefolder $base --ostype Ubuntu_64 --register
# Target only the newly registered UUID for every subsequent VM operation.
$info = @(Invoke-PlayingMonkeyVBox showvminfo $name --machinereadable)
$uuidLine = $info | Where-Object { $_ -match '^UUID="[0-9a-fA-F-]{36}"$' } | Select-Object -First 1
if (-not $uuidLine) { throw 'Cannot identify the new VM. Check VirtualBox Manager.' }
$vm = $uuidLine.Split('"')[1]
Invoke-PlayingMonkeyVBox modifyvm $vm --memory 4096 --cpus 4 --ioapic on --boot1 disk --boot2 dvd --boot3 none --boot4 none --nic1 nat --natpf1 "ssh,tcp,127.0.0.1,$SshPort,,22"
Invoke-PlayingMonkeyVBox storagectl $vm --name SATA --add sata --controller IntelAhci --portcount 2 --bootable on
Invoke-PlayingMonkeyVBox createmedium disk --filename $disk --size 81920 --format VDI --variant Standard
Invoke-PlayingMonkeyVBox storageattach $vm --storagectl SATA --port 0 --device 0 --type hdd --medium $disk
Invoke-PlayingMonkeyVBox storageattach $vm --storagectl SATA --port 1 --device 0 --type dvddrive --medium $image.FullName
Invoke-PlayingMonkeyVBox startvm $vm --type gui
Write-Host 'In Ubuntu setup, choose hostname playingmonkey-server and select Install OpenSSH server.'
Write-Host "After setup and host key verification, connect from Windows with ssh -p $SshPort pmadmin@127.0.0.1"
