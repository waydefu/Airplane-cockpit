# 零散的小工具

不屬於正式測試，多數要網站在跑、要 Playwright。寫法很簡短，用前先看程式開頭的埠與版本。

| 檔案 | 用途 |
| --- | --- |
| `look.mjs`、`shots.mjs`、`shots7.mjs`、`fly.mjs`、`turned.mjs` | 拍座艙、機外、空中、轉向後的畫面 |
| `uishot.mjs`、`uishot2.mjs`、`tabpix/shot.mjs` | 拍手機介面、平板頁面 |
| `size.mjs` | 第一次開網站要下載多少 |
| `slow.mjs`、`why.mjs`、`scr/why.*` | 哪一格慢、為什麼重畫 |
| `cut.mjs`、`dur.mjs`、`where.mjs`、`lamps.mjs`、`lampuv.*`、`glassgeo.mjs` | 查貼圖、對話長度、控制器位置、燈具、玻璃幾何 |
| `sheet.py`、`pair.py`、`pv.py` | 拼圖、新舊並排、快速看雲 |
| `glasspix/` | 玻璃反射的拍攝與速度量測；`panes.json` 是 `panes.mjs` 算出的窗片，`stage-*.mjs` 是不同畫質的拍攝台 |

**狀況**：`where.mjs` 整理後試跑正常，其餘 `NOT_RUN`。`reviews/glassreview` 有幾支要 `glasspix/inside.json`（14 MB，用 `glasspix/inside.mjs` 重做）。
