# 燈看起來的樣子，第三版（2026-12-25）

分支 `claude/lights-look`，提交 eaa188b。改前是當時的 main（abef25d）。畫面都是軟體繪圖，不是手機。

這四張重拍過：第一次拍的時候 `rig.mjs` 沒有鋪上跑道鋪面（`env.pave()`），改前改後都不是遊戲裡的樣子。鋪上後才發現跑道中央比 main 暗，eaa188b 修正。

| 圖 | 內容 |
| --- | --- |
| v5-1-runway.jpg | 21:00 起飛滾行：正面、側面、後上方；對準跑道時機長看到的 |
| v5-2-ground.jpg | 滑行全開燈、滑行燈照到拖車與電源車、5:05 正對跑道 |
| v5-3-details.jpg | 指揮棒整支發光、只開儀表的微光 |
| v5-4-on-off.jpg | 同一個場景開燈與關燈：滑行、等待點、後推、黎明的尾翼 |

## 做法

- 飛機的燈只有一份光錐：`src/ship-light-logic.mjs`。固定在飛機座標，每種材質呼叫 `shipLight(p, n)`。
- 光照 E = I/d²，加上去之前壓縮成 1.75·x^0.37，因為畫面不像眼睛能同時看清很亮與很暗。壓縮量是示意。
- 著色器與 JS 版在 90 個點比對過，最大差 0.0008（`tools/glsl.mjs`）。
- 落地燈 700 kcd 是轉述，原文要付費，沒有讀到；見 REFERENCES。

## 工具

`tools/` 裡的 `REPO`、`SCRATCH` 要換成自己的路徑，並先在 repo 開 `python3 -m http.server 8131`。

- `rig.mjs 埠 輸出資料夾 鏡頭名稱…`：拍一張，並印出繪製次數。`pair.py` 併成改前改後。
- `bt.sh`、`smoke.sh`：分段跑瀏覽器測試。

## 還沒做

- 光沒有影子：車後面的地面照樣亮。
- 雲與霧裡沒有光柱；遠處全景圖上的建築不會亮。
- 客艙調暗要等 `claude/lights-order` 合併，改用它的 `cabinLight(state, dark)`（`aircraft-lights.mjs` 現在自己有一個只看電力的）。

## 複查後的修正（v6，提交 933ed9a）

改前是 eaa188b。`v6-1-takeoff-climb.jpg`：抬頭時跑道上的白斑、2,000 呎時機頭下方的灰白、後推對接時被舊拖車的框擋住的指揮棒。`v6-2-wands-from-seat.jpg`：從機長席看指揮棒，五種天氣與時間。
