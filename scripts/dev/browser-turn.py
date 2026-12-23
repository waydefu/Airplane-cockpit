#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-only
"""Several groups on one machine: wait for a free place before starting a browser test.

    python3 scripts/dev/browser-turn.py node tests/browser-smoke.mjs

One place is always open, the second while the load is below the number of cores, the third below three quarters of it.
The places are files in A320_TURN_DIR (default: a320-browser-turn in the temporary folder); all groups must use the same folder."""
import fcntl, os, subprocess, sys, tempfile, time

if len(sys.argv) < 2:
    sys.exit(__doc__)
folder = os.environ.get("A320_TURN_DIR") or os.path.join(tempfile.gettempdir(), "a320-browser-turn")
os.makedirs(folder, exist_ok=True)
cores = os.cpu_count() or 1


def place():
    load = os.getloadavg()[0]
    for number in range(1 + (load < cores) + (load < cores * .75)):
        handle = open(os.path.join(folder, f"place{number + 1}"), "a")
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return handle
        except OSError:
            handle.close()


mine = place()
while not mine:
    time.sleep(1)
    mine = place()
code = subprocess.call(sys.argv[1:])
sys.exit(code if code >= 0 else 128 - code)
