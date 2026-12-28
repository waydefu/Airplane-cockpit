#!/bin/bash
# run.sh 輸出夾 工作檔 : 每行「地點 天氣 時間 JSON」，三個一起跑
o=$1; while read -r at w t j;do [ -z "$at" ]&&continue; while [ $(jobs -rp|wc -l) -ge 2 ];do wait -n;done; node "$(dirname "$0")/shots.mjs" "$o" "$at" "$w" "$t" "$j" & done <"$2"; wait
