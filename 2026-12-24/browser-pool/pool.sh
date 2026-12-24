#!/bin/bash
# 瀏覽器測試一次跑四個。用法：pool.sh <程式資料夾> <每張畫面至少幾毫秒，平常 0> "<工作名稱的正規式>"
# 例：pool.sh ~/Airplane-cockpit 0 "^lean"；pool.sh ~/Airplane-cockpit 250 "hands-phone"
# 工作清單是旁邊的 jobs.txt（名稱|環境變數|測試檔）；記錄在 ${A320_WORK:?}/pool-<毫秒>/<名稱>.log；每個最多 400 秒。
# 先在程式資料夾準備好（HANDOVER 的「本機跑瀏覽器測試」）：node_modules 連結與 8123 埠的網站。
H=$(cd "$(dirname "$0")" && pwd); cd "$1" || exit 1; O=${A320_WORK:?}/pool-$2; mkdir -p "$O"
export SMOKE_URL=http://127.0.0.1:8123/ SMOKE_CHANNEL= SMOKE_FRAME_MS=$2 O
grep -E "$3" "$H/jobs.txt" | xargs -P 4 -d '\n' -I{} bash -c 'IFS="|" read n e f <<< "{}"; s=$(date +%s); env $e timeout 400 node tests/$f.mjs > $O/$n.log 2>&1; echo "$n exit $? $(( $(date +%s)-s )) s"'
