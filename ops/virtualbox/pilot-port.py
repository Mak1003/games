"""Guard the Ubuntu player pilot port before opening its SQLite file."""
import os
from pathlib import Path
import re
import select
import signal
import subprocess
import sys


def listeners():
    output = subprocess.check_output(
        ['ss', '-H', '-lntp', 'sport = :3001'], text=True
    )
    return output.splitlines()


def restart_pilot(rows):
    # Never stop an unrelated server, even one run by the same user.
    refused = ('Port 3001 is in use. Could not confirm it belongs to this '
               'Phase 2C checkout. Nothing was stopped.\n' + '\n'.join(rows))
    pids = re.findall(r'pid=(\d+),', rows[0])
    if len(rows) != 1 or len(pids) != 1 or rows[0].split()[3] != '127.0.0.1:3001':
        sys.exit(refused)
    pid = int(pids[0])
    proc = Path('/proc') / str(pid)
    db = Path.home() / '.local/state/playingmonkey/pilot.sqlite'
    try:
        # Refer to the same process throughout, even if the PID is recycled.
        handle = os.pidfd_open(pid)
        args = (proc / 'cmdline').read_bytes().rstrip(b'\0').split(b'\0')
        if (proc.stat().st_uid != os.getuid()
                or not (proc / 'cwd').samefile(Path.cwd())
                or (proc / 'exe').readlink().name != 'node'
                or args[1:] != [b'scripts/local.mjs', b'--players', b'--persist']
                or not any(fd.resolve() == db.resolve() for fd in (proc / 'fd').iterdir())
                or listeners() != rows):
            sys.exit(refused)
        signal.pidfd_send_signal(handle, signal.SIGTERM)
    except OSError as exc:
        sys.exit(f'{refused}\n{exc}')
    poll = select.poll()
    poll.register(handle, select.POLLIN)
    if not poll.poll(8000) or listeners():
        sys.exit('Port 3001 did not become available. No forced stop attempted.')
    print('Previous Phase 2C pilot stopped.')


if __name__ == '__main__':
    rows = listeners()
    if rows:
        if sys.argv[1:] != ['restart']:
            sys.exit('Port 3001 is busy. To replace this pilot, run '
                     'bash ops/virtualbox/phase-2c.sh restart\n' + '\n'.join(rows))
        restart_pilot(rows)
