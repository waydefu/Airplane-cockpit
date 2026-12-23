#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-only
"""Tokens and working time of this project, added up from the local session records, as the tables in docs/WORKLOG.zh-TW.md.

    python3 scripts/dev/usage.py [folder with the *.jsonl records]

Every answer is counted once. A pause of more than 15 minutes does not count as working time.
The sum is not the usage of the plan, and work done on another machine is not in it."""
import glob, json, os, sys
from datetime import datetime

KEYS = ("output_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "input_tokens")
PAUSE = 900


def busy(times):
    times = sorted(times)
    return sum(b - a for a, b in zip(times, times[1:]) if b - a < PAUSE) / 3600


def read(files):
    seen, everything, hours = {}, [], 0
    for name in files:
        times = []
        with open(name, errors="ignore") as lines:
            for line in lines:
                try:
                    entry = json.loads(line)
                except ValueError:
                    continue
                if not isinstance(entry, dict):
                    continue
                if entry.get("timestamp"):
                    times.append(datetime.fromisoformat(entry["timestamp"].replace("Z", "+00:00")).timestamp())
                message = entry.get("message")
                usage = message.get("usage") if isinstance(message, dict) else None
                if usage and message.get("id"):
                    old = seen.setdefault(message["id"], dict.fromkeys(KEYS, 0))
                    for key in KEYS:
                        old[key] = max(old[key], usage.get(key) or 0)
        hours += busy(times)
        everything += times
    total = {key: sum(one[key] for one in seen.values()) for key in KEYS}
    return total, hours, busy(everything)


root = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser("~/.claude/projects/" + os.getcwd().replace("/", "-"))
talk = glob.glob(root + "/*.jsonl")
agents = [f for f in glob.glob(root + "/*/subagents/**/*.jsonl", recursive=True) if "journal" not in f]
if not talk and not agents:
    sys.exit("no records in " + root)
rows = [("對話", talk), ("背景代理", agents), ("合計", talk + agents)]
print("| 項目 | 份數 | 產出 | 寫入快取 | 快取重讀 | 合計（百萬 token） | 工時加總 | 實際經過 |\n| --- | --- | --- | --- | --- | --- | --- | --- |")
for label, files in rows:
    total, hours, elapsed = read(files)
    m = [total[k] / 1e6 for k in KEYS]
    print(f"| {label} | {len(files)} | {m[0]:.1f} | {m[1]:.0f} | {m[2]:.0f} | {sum(m):.0f} | {hours:.0f} 小時 | {elapsed:.1f} 小時 |")
