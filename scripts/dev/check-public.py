#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-only
"""Look through everything a push would publish, the older commits included, before it goes to a public repository.

    python3 scripts/dev/check-public.py [base, default origin/main] [branch, default HEAD]

Reports private data, local paths, keys, phone models, and files that are only in the history. Ends with 1 if a person has to look."""
import re, subprocess, sys

base, tip = (sys.argv[1:] + ["origin/main", "HEAD"][len(sys.argv) - 1:])[:2]
RULES = {
    "mail address": rb"[\w.+-]+@(?!users\.noreply|noreply|anthropic\.com|example\.)[\w-]+\.(?:com|net|org|tw)\b",
    "local path": rb"/(?:tmp|root|home)/[\w.-]+/",
    "key": rb"gh[pousr]_\w{20}|github_pat_|AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY|sk-ant-",
    "private folder": rb"drive\.google\.com|docs\.google\.com",
    "phone model": rb"(?i)\b(?:poco ?[fx]\d|zenfone|galaxy s\d|pixel \d|redmi)",
}
PACKED = re.compile(r"\.(ktx2|glb|bin|gz|xz|zip|mp3|m4a|opus|mp4|webp|avif|png|jpe?g|woff2?|wasm)$", re.I)


def git(*args, data=None):
    return subprocess.run(["git", *args], input=data, capture_output=True, check=True).stdout


paths = {}
for line in git("rev-list", "--objects", f"{base}..{tip}").decode().splitlines():
    name, _, path = line.partition(" ")
    if path:
        paths[name] = path
kept = {line.split()[2] for line in git("ls-tree", "-r", tip).decode().splitlines()}
sizes = {}
for line in git("cat-file", "--batch-check", data="\n".join(paths).encode()).decode().splitlines():
    name, kind, size = line.split()
    if kind == "blob":
        sizes[name] = int(size)

found = 0
for name, size in sizes.items():
    where = paths[name] + ("" if name in kept else " (older commit)")
    if PACKED.search(paths[name]):
        if name not in kept and size > 100_000:
            print(f"only in the history, {size / 1e6:.1f} MB: {where}")
        continue
    if paths[name] == "scripts/dev/check-public.py":  # its own patterns
        continue
    text = git("cat-file", "blob", name)
    for rule, pattern in RULES.items():
        for hit in {m.group().decode(errors="replace") for m in re.finditer(pattern, text)}:
            found += 1
            print(f"{rule}: {hit!r} in {where}")
for rule, pattern in RULES.items():
    for hit in set(re.findall(pattern, re.sub(rb"(?m)^Co-Authored-By:.*$", b"", git("log", "--format=%B", f"{base}..{tip}")))):
        found += 1
        print(f"{rule}: {hit!r} in a commit message")
print(f"{len(sizes)} new files, {sum(sizes.values()) / 1e6:.1f} MB; {found} to look at. Pictures, sound and packed files are not read: look at them yourself.")
sys.exit(1 if found else 0)
