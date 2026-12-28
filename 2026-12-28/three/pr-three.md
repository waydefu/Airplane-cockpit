three.js 改由本站提供，不能由本站散布的三個檔改成有兩個來源，公用網站偶爾擋人時，座艙一樣打得開。

Refs #25

## 看得到的改變

- 平常：畫面和操作都沒有變。
- cdn.jsdelivr.net 擋住或連不上時：以前座艙打不開；現在大部分程式在本站，其餘三個檔立刻改向 unpkg.com 拿同一版，座艙照常開。
- cdn.jsdelivr.net 完全沒有回應時：6 秒後也向 unpkg.com 要，誰先送來正確的檔案就用誰，不會放棄慢但還在傳的那個。本機量到約 10 秒打開。有回應的來源會記在瀏覽器，下次先問它。
- 兩個來源都不行時：和以前一樣，畫面說明原因（例如「伺服器回應 403」），可以按「重試」，「系統」面板仍可操作。一個拒絕、另一個一直沒有回應時，要約 99 秒才說失敗，因為沒有回應的那個照一般規則重試。
- 有人在中間把檔案換成別的網頁（例如登入頁）時，會說「收到的是別的網頁」，不再說「網站可能剛更新」。
- 「授權與來源」多一句 three.js 的授權。

**哪些檔在哪裡**

| 檔案 | 從哪裡來 | 原因 |
| --- | --- | --- |
| three.js 核心與 10 個附加模組 | 本站 `public/vendor/three-0.186.1/` | MIT、ISC、BSD，都和 GPL-2.0 相容 |
| 貼圖解碼器（2 個檔） | jsDelivr，備用 unpkg | Apache-2.0，照原來的決定不散布 |
| three.js 的繪圖程式 `three.module.js` | jsDelivr，備用 unpkg | 含 Apache-2.0 的段落，不由本站散布，見下面 |

**兩個授權上的決定**（理由在 LICENSE-REVIEW）

1. 繪圖程式 `three.module.js` 留在兩個外站，本站不散布。它標示 MIT，但有幾段著色器照抄或改寫自 Apache-2.0 的專案（Khronos glTF-Sample-Viewer、Google Filament），和貼圖解碼器是同一種情形。
2. 本站的核心去掉了 `CatmullRomCurve3`（含 `CubicPoly`）：它改寫自 Stack Overflow 的回答，授權是 CC BY-SA 3.0，和 GPL-2.0-only 不相容。所以這個檔是 three.js 的**修改版**，檔案開頭、three.json 和 NOTICE.txt 都有註明。留下一個自己寫的同名空類別，因為繪圖程式會把核心的每個名稱再轉出去，少了名稱就無法啟動；沒有任何程式真的用到它，用到會直接報錯。換版本時，那一段只要不同，製作就會停下來。

核心註解裡寫明的其他出處都逐項查過，有三處找不到授權，列在 LICENSE-REVIEW 的表和 NOTICE.txt。

這是工程上的判斷，不是法律意見。

## 驗證

- 測試的 commit：`0296987`（已併入 #121）
- `node --check`、`bash scripts/verify-assets.sh` 通過；`node --test tests/*.test.mjs` 1569 項全過，沒有跳過。
- 瀏覽器（本機，用真的 jsDelivr），都通過：
  - 去掉 `CatmullRomCurve3` 之後：smoke 的 fallback、desktop、`network:hosts`、`network:modules`、`network:outside-faults`，touch 的 crew。
  - 去掉之前（`fc31937`，其他網站程式相同）：smoke 全部，包括每一項 network；controls 的面板（桌面、手機）與座艙（桌面）；touch（手機）全部；time。
- 發布後馬上重新載入：用 `main` 的舊版加這個版本、`Cache-Control: max-age=600` 和真的瀏覽器快取試過，舊模組還在快取裡也能打開。舊網頁遇到新程式時會說「版本不一致」，按一次按鈕就好。做法是在匯入表替七個和版本有關的模組換網址。
- 新測試 `network:hosts`：第一個來源對全部、只對 .js、只對 .wasm 回應 403 時，都改用第二個並完整載入；兩個都 403 時畫面說明原因，恢復後在同一頁重試成功；第一個沒有回應、兩個都送來別的網頁、第二次造訪，也都測。測試自己準備檔案，不必兩個網站同時正常。
- 兩個來源的三個檔都下載過，雜湊與 npm 套件相同；npm 套件本身對過 npm 公布的 integrity。`build-three.mjs` 跑兩次，結果逐位元相同。
- 已併入 main 的 `347458a`（#122–#124），之後最後一個 commit 是 `414f9ce`：單元測試 1613 項全過，`browser-land` 通過，第一個來源拒絕時也拿得到繪圖程式。
- 之後的兩個 commit（`43f8d76`）：單元測試全過，smoke 的 fallback、desktop、`network:hosts`、`network:modules` 與 `browser-land` 通過。
- 為了新做法改過的既有測試：
  - `browser-land` 自己組出景物，不經過網頁，所以改成自己先要繪圖程式；第一輪自動檢查因此失敗過；第二次失敗是第一個來源拒絕它，現在和網站一樣會改問第二個。
  - 「沒有 3D 畫面」的測試（controls、time、touch、smoke）原本擋 jsDelivr，現在擋兩個來源，結果一樣：沒有 3D，其餘可用。
  - `network:modules` 的三個檔名改成本站的路徑，情境不變。
  - `land-worker` 的假解碼器換一種給法，因為讀解碼器現在一定核對雜湊；其中一處改在開啟前就記下 worker 的數量，因為假解碼器不再等網路。
  - `code` 裡比對 CDN 版本的那一項由 `library-hosts` 的測試取代：三個雜湊要和 `three.json` 裡、由核對過的 npm 套件算出來的相同。
- 測試時抓到自己的一個錯並修好：接著上次的飛行時，離場流程比座艙先載入，那時繪圖程式還沒到，座艙就打不開。現在離場流程只用本站的核心，不必等繪圖程式；加了測試，也重跑了原本失敗的那一項（touch 的 crew）。
- 誰複查過：沒有參與的人複查過 `5a18c8d`，提出八點，沒有擋路的；程式和文件上的七點已處理，AGENTS.md 的文字另外請維護者決定。同一位再複查到 `0296987`：八點和去掉的那一段都沒有擋路的問題，另提出下次更新 three.js 時可能新舊混用，已在 `43f8d76` 處理（這兩個 commit 沒有再複查）。

## 還沒做、還沒確認

- 真機：`NOT_RUN`，這裡沒有手機；Safari 也沒有試。
- `NOT_RUN` 其餘瀏覽器測試（story、depart、hands、land、outside、screens、sound 等）：交給自動檢查。
- `NOT_RUN` 新舊畫面逐點比對：three.js 是同一版，只是縮小的工具版本不同。

## 影響

- 多下載多少：第一次約多 34 KB（壓縮後 234 → 268 KB，約 7.5 MB 的一小部分）。其中約 30 KB 是因為繪圖程式改用沒有縮小的原檔：jsDelivr 的縮小版是它自己臨時做的，unpkg 沒有，也不能固定雜湊。本站的檔案縮小後 163 KB；不縮小會是 375 KB，所以用固定版本的 terser 縮小。向 unpkg 拿時，因為它用 gzip，再多約 27 KB。
- 素材、授權或雜湊有沒有變：three.js 的核心與附加模組現在由本站散布，授權全文與聲明在 `public/vendor/three-0.186.1/` 的 LICENSE 和 NOTICE.txt，來源與雜湊在 three.json。貼圖解碼器的決定沒有變。
- 使用者的瀏覽器會連到的外站：原本只有 jsDelivr；它失敗或 6 秒沒有回應時才多 unpkg.com；上次是 unpkg.com 有回應的話，下次先問它。只取檔案，不送資料。
- 有沒有改到 `.github/`、`governance/` 或檢查腳本：兩處，都沒有放寬。
  - `.github/workflows/browser-smoke.yml`：smoke 的 network 從一個工作分成兩個（`network`、`network-outside`），第一個多了 `network:hosts`。原因是慢的機器上一個工作剛好超過 20 分鐘的上限；上限沒有改。`tests/workflows.test.mjs` 新增一項，核對沒有漏掉任何一部分。照最近幾次自動檢查的時間估計，一般機器上兩個工作約 8 分半和 7 分鐘，最慢約 13 分鐘；`network:hosts` 還沒有在自動檢查上跑過，它的時間是由本機推算。
  - `scripts/verify-assets.sh`：只有增加。固定 three.json、LICENSE、NOTICE.txt 的雜湊，核對 `public/vendor/` 的每一個檔；多出來的檔或資料夾也會被擋下（各放一個試過）。
- 怎麼退回：還原這次合併。

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01SVHoFuhy8FpLR8dMRm3WpE
