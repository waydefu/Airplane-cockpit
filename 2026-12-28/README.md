# 2026-12-28 收工時的筆記

先讀 main 的 `docs/HANDOVER.zh-TW.md`；兩邊不同時以它為準。`WORK` 是當時的工作資料夾，已經不存在。內部說明多半是英文。

| 資料夾 | 內容 | 狀態 |
| --- | --- | --- |
| `bus/` | 接駁車：交接、上限、花費、前後對照圖。程式在 `backup/bus` | 外形是樣品，等使用者看圖；還不會開 |
| `font/` | 手機裝中文字型時的版面。程式在 `backup/phone-chinese-font` | 未完成 |
| `light/` | 座艙的光、機外的光、儀表與內裝的樣品（另一個聊天寫的） | 見裡面的說明 |
| `airport/grass/`、`airport/skin/` | 草地 #122、飛機外觀 #127：說明、圖、量測工具（花費、跳動） | 已上線 |
| `flow/` | 載重表 #123、起飛簡報 #124 的說明；`proposal-text-size.md` 是平板字放大的提案，還沒問使用者 | 已上線 |
| `three/` | three.js 改放本站 #125：說明與「更新後第一次載入」的測試程式 | 已上線 |
| `tools/` | `ciwatch.sh`：等一個 commit 的檢查跑完，全是外站失敗才重跑一次。`up121.py`、`up124.py`：更新工作單 #25 的寫法。`RULES.md` 等是三組的分工說明 | 可以再用 |

- `airport/grass/kept.cjs`：本機測試改用存好的 three.js，不碰 jsDelivr：`NODE_OPTIONS="-r 路徑/kept.cjs" node tests/….mjs`。第一次會用 curl 把檔案抓到旁邊的 `cdn/`。
- 查手機版面要裝中文字型的機器；檢查機沒有。
- 每張畫面都變慢的測試法：`tests/browser-touch.mjs` 的 `early`。
