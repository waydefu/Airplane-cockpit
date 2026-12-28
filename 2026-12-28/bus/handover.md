# 接駁車：交接（2026-12-28，未完成）

分支 `claude/round1-bus`，從 main `347458a` 開始，兩個提交：`f7f8181`（外形）、`2798c6e`（擺上停機位）。沒有推上去，沒有人複查，使用者還沒看過樣張。

## 做好的
- 新的低底盤接駁車：車身、玻璃、車內（座椅、扶手、駕駛）、輪子、燈、車頂冷氣、使用痕跡。停在原來的位置附近，會開關靠飛機那一側的三個車門。
- 旅客從車上地板走下來，不再踩在車子裡面的地上。
- 接駁車在地面上有太陽的影子（`ground-lines.mjs`）。陰影圖只到 z = 23，車停在 z = 30，以前沒有影子。
- 模型自己一個小檔案 `bus.glb`，貼圖用 `ground.glb` 的；`ground.glb` 逐位元沒變。

## 還沒做的
- 不會開過來、不會開走，一直停在那裡。只有一台。
- 方向盤轉角、輪子滾動、右側車門、頭燈與警示燈的畫法都在，但沒有東西去用；道路上的圖是另外擺的。
- 頭燈照在地面的光、燈的光芒（`ground-glow`、`ground-stars`）還沒接。
- 三個門都開，旅客只走前、後兩個。車裡沒有等著下車的人。車身沒有字和編號。
- 外部視角的鏡頭目標最遠只到 z = 20，從飛機這一側最近約 8 公尺。
- 座艙裡看不到它：網站在座艙裡本來就不畫地勤車輛，前後都一樣。

## 上限與結果（上限在動手前寫下，見 budget.txt）
| 項目 | 上限 | 結果 |
| --- | --- | --- |
| 三角形，一台 | 6,000（最多兩台） | 4,076（舊的上限 400） |
| 多幾次繪製 | 1 | 1（玻璃）；少一次陰影繪製 |
| `bus.glb` | 45 KB | 22.7 KB |
| 程式，壓縮後 | 5 KB | 約 3.1 KB |
| 整個停機位，和 main 比 | +3% | 低 +2.6%、中 +0.7%、高 +2.0% |
| 靠近接駁車，和 main 比 | +10% | 低 +9.5%、中 +6.3%、高 +7.5% |

花費是電腦上的軟體繪圖，每次相差可到一成，只能比前後，不是手機幀率。「整個停機位」是玻璃最後一次簡化之前量的。

## 查到的
- 長 13.9、高 3.1、寬 2.7 或 3.0 公尺，最多 112 人（座位最多 14），地板高約 0.28–0.29：[Siemens](https://assets.new.siemens.com/siemens/assets/api/uuid:52495109232b1176df25668b35daa19243bf8b58/electric-bus-for-airports-en.pdf)
- 軸距 7.1 公尺、每側三個寬門、地板全平：[Cobus 3000 型錄](https://wikibus.blob.core.windows.net/sources5752/COBUS%203000.pdf)
- 15 張 Wikimedia Commons 照片，作者與授權逐張列在 `docs/REFERENCES.zh-TW.md` 第 20 節。只看尺寸與構造，沒有放進倉庫。
- 松山實際用哪一種車沒有查到。車門往車內轉開是從車內照片推測的，標示意。
- Commons 的搜尋介面會回「太多請求」，要隔十幾秒再問。

## 移動的計畫（五行）
1. 接駁車變成 `boarding` 的車輛：照 `ground-layout.mjs` 的路線與時間窗，沿機頭前的道路開來，路口讓車；旁邊的 87、89 號位是空的，可以在 87 那一側掉頭。
2. 停在登機梯左邊、車頭朝道路，用右側車門下客，之後直接往前開走，不必倒車。
3. 一台最多 112 人，示意每台 72 人左右：144 人兩台，第二台等第一台走了才靠過來；人數少就只來一台。
4. 門全開才下車，最後一人離開 3 秒後關門開走；旅客的路線避開車身，車子移動時附近不能有人。
5. 舊存檔由 `boarding` 的進度算出車在哪裡，不加新欄位；提早請走、快轉用現有的 `createShare`、`pace`，每一種都寫測試。

## 怎麼接下去
1. 先給使用者看 `show/` 的三張圖，同意外形再做移動。
2. 把 main 合進分支。飛機組正在重做 `aircraft.glb`，`verify-assets.sh`、`code.mjs`、`ARCHITECTURE`、`LICENSE-REVIEW` 可能要合併。
3. 改外形：`scripts/ground/bus-shell.mjs`、`bus.mjs`，再跑 `A320_TOOLS=… node scripts/build-bus.mjs`，更新 `verify-assets.sh` 的雜湊。
4. `src/bus.mjs` 會替換 `outside-material.mjs` 裡的幾行；那幾行改了，它會直接報錯，不會默默畫錯。
5. 拍圖 `look.mjs`、`shoot.sh`，量花費 `cost.sh`（要自己開 8181 新版、8182 舊版兩個伺服器；three.js 用 `../three-npm`）。

## 檢查
- 通過：`node --check`、單元測試 1605 項、`verify-assets.sh`。
- `browser-outside` 手機 views 失敗兩次，都停在「the card at 360x640」。這是這台機器上以前就有的失敗，CI 上會過；這次沒有在 main 上重跑對照。
- `NOT_RUN`（收工，停在這裡）：其他瀏覽器測試，包括 `browser-outside` walk 與電腦版、`browser-smoke` 的 network:outside、outside-faults、outside-program、crew、lost、apply，以及 `browser-lean`。地勤多了一個下載檔案，**合併前一定要跑這些**。真機、CI 也沒跑。

## 現在壞掉的
- 沒有已知的錯誤。沒跑的測試裡可能有。

## 圖
- `show/1-day.jpg`、`show/2-night.jpg`：左邊現在，右邊新的；近看、車頭、另一側、從登機梯上看
- `show/3-road.jpg`：擺在道路上的樣張，白天與黃昏
- `pics/`：原圖
