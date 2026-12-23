#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-only
# The pictures of the sky, from nothing: made-up cloud fields, a slow drawing of their light, colour tables, files of the page.
# bash scripts/sky/build.sh [everything|tables]
#   everything  one to two hours on four processor cores, about 2 GB in the cache folder; what is already there is not drawn again
#   tables      only colours and brightness (skies.py) anew; needs the results of an earlier full run
# Needs g++ (C++20), Python 3 with numpy and Pillow 11.3 or newer (AVIF). A320_CACHE: folder to keep. THREADS: cores to use.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; page="$here/../../public/assets/sky"
cache="${A320_CACHE:-/tmp/a320-cache}/sky"; export THREADS="${THREADS:-4}"
mkdir -p "$cache/src" "$cache/out/web"; cp "$here"/*.py "$here"/*.cpp "$here"/*.hpp "$cache/src/"; cd "$cache/src"
for tool in bake lut; do g++ -O3 -march=native -ffast-math -std=c++20 -pthread "$tool.cpp" -o "../$tool"; done
draw(){ local out="$2"; [[ -f "../out/$out.done" ]] || { python3 run.py "$@"; touch "../out/$out.done"; }; }
piece(){ [[ -f "../out/$2.tile" ]] || { python3 run.py "$1" piece "${@:3}" "tile=../out/part.tile"; mv ../out/part.tile "../out/$2.tile"; }; }
if [[ "${1:-everything}" == everything ]]; then
  for name in fair broken2 closed burning layers streaks cirrus; do [[ -f "../out/$name.t" ]] || python3 field.py "$name" "../out/$name"; done
  # Views from the ground. sun: height of the sun; spread and low: how wide and how flat the light comes at dusk.
  draw fair F38 sun=38 w=4096 h=1024
  draw fair F8 sun=8 spread=2 low=.12 w=3072 h=768
  draw broken2 B2 sun=38 w=4096 h=1024
  draw broken2 B8 sun=8 spread=2 low=.12 w=3072 h=768
  draw closed C38 sun=38 w=4096 h=1024
  draw burning E sun=-4 spread=3 low=.18 w=4096 h=1024
  draw layers Y sun=-3.5 spread=3 low=.25 w=4096 h=1024
  draw streaks K sun=-3 spread=3 low=.4 w=4096 h=1024
  draw cirrus CD sun=38 w=2048 h=512
  draw cirrus CE sun=-4 spread=3 low=.3 w=2048 h=512
  # Pieces that repeat, for the climb.
  piece fair fair sun=38
  piece broken2 broken sun=38
  piece closed closed sun=38
  piece burning burning sun=-3 spread=3 low=.18
  piece layers layers sun=-3.5 spread=3 low=.25
  piece streaks streaks sun=-3 spread=3 low=.4
  python3 make.py all
else
  python3 make.py tables
fi
python3 web.py "$page"
