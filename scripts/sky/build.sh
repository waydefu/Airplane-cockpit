#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-only
# The pictures of the sky, from nothing: made-up cloud fields, a slow drawing of their light, colour tables, files of the page.
# bash scripts/sky/build.sh [everything|tables]
#   everything  about two hours on four processor cores, about 2 GB in the cache folder; what is already there is not drawn again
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
  for name in few fair broken2 grey scud cirrus; do [[ -f "../out/$name.t" ]] || python3 field.py "$name" "../out/$name"; done
  # Views from the ground. sun: height of the sun; spread and low: how wide and how flat the light comes at dusk.
  wide="w=4096 h=1024"; mid="w=3072 h=768"; small="w=2560 h=640"; dusk="sun=-3.5 spread=3"; side="sun=8 spread=2 low=.12"
  draw few W38 sun=38 $wide;       draw few W8 $side $mid;       draw few WU $dusk low=.2 $wide
  draw fair F38 sun=38 $wide;      draw fair F8 $side $mid;      draw fair FU $dusk low=.25 $wide
  draw broken2 B2 sun=38 $wide;    draw broken2 B8 $side $mid;   draw broken2 BU $dusk low=.2 $wide
  draw grey G38 sun=38 $wide
  draw scud S38 sun=38 $small;     draw scud S8 $side $small;    draw scud SU $dusk low=.2 $small
  draw cirrus CD sun=38 w=2048 h=512; draw cirrus CE sun=-4 spread=3 low=.3 w=2048 h=512
  # Pieces that repeat, for the climb.
  piece few few sun=38; piece fair scattered sun=38; piece broken2 broken sun=38; piece grey grey sun=38
  [[ -f ../out/sheet.npy ]] || python3 thin.py
  python3 make.py all
else
  python3 make.py tables
fi
python3 web.py "$page"
