#!/bin/bash
# 把這裡的工具放回它們原本的資料夾名稱，並取出它們要讀的幾個程式版本。
# 用法：layout.sh <Airplane-cockpit 的 git 資料夾> <新的工作資料夾>
set -e
here=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$1" && pwd); mkdir -p "$2"; work=$(cd "$2" && pwd)
put(){ mkdir -p "$work/$2"; cp -r "$here/$1/." "$work/$2/"; }
put film film; put sound-research sfx; put sound-levels sfx-db; put sound-space sfx-space; put sound-tools snd-tools
put exterior-research ext; put sky sky2; put ground-texture bake; put browser-pool pool; put reviews .; put page-tools .; rm -f "$work/README.md"
tree(){ [ -e "$work/$1" ] || git -C "$repo" worktree add --detach "$work/$1" "$2" >/dev/null; }
tree step7 15a6609142a7888d6aa91f66ca0a3157615f3522
tree filmsrc 2a48198400aec8ff3d594f42f11ec3890872b6b0
tree step4 a54f2046f25baec4a7e306d2b97cba85f6a24fb1
tree step4x 5a7ed952ee5b48fbc01846870ad34f1de1aa9476
tree ui 45bf7b64c3f6e8e93c9dd5171f9103b0634febe2
tree glass 5b576d26d41def14449b00c5fd2a7bcab67965d1
tree tab 05b743de7c9ecefe328e7a9f42b02772d9969ebd
tree snd 462df64686fc64a6d37ac02bdacef92e06cc2b71
tree snd-base cff4b354c597d448af9590f31361e380109bcb69
tree tab-main ec87e4e45f53eb902133ec0c52cc6cc6a1a40fe6
git -C "$work/filmsrc" apply "$here/film/filmsrc-patch/film-only.patch" 2>/dev/null || echo "filmsrc：補丁沒有套上（可能已經套過）"
ln -sfn "$work/snd-base" "$work/tabreview/base"; ln -sfn "$work/tab-main" "$work/tabreview/main"; ln -sfn "$work/snd-base" "$work/sndreview/main"
mkdir -p "$work/tarcmp/new"; tar xzf "$work/step7/public/assets/a320/flightgear-source.tar.gz" -C "$work/tarcmp/new"
mkdir -p "$work/film/own"; for t in flightgear-source flightgear-audio-source; do tar xzf "$work/step7/public/assets/a320/$t.tar.gz" -C "$work/film/own"; done
mkdir -p "$work/sfx/plan/sim"; cp -r "$work/step7/src" "$work/sfx/plan/sim/"
echo "export A320_WORK=$work NODE_TOOLS=<放 node_modules/playwright 的資料夾>"
