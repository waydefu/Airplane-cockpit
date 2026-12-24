# 真機聲音的研究

`REPORT.zh-TW.md` 是結論：網站的聲音和真機差在哪、查到的事實與來源、可用的錄音、做法、還沒查到的。其餘是量測程式。

- `audit/`：錄下網站現有的聲音並量測。`render.mjs` 用瀏覽器錄（埠 8126），`contrib.mjs <程式資料夾>` 列出每個循環聲有多大聲，`a1`～`a4.py` 量頻譜與重複，`raw/*.json` 與 `scenes-measured.json` 是當時的結果。
- `plan/bin/`：`ptu.mjs`、`start.mjs` 跑模擬看 PTU 與啟動順序；`m1`～`m4.py` 試算新聲音，讀 `audit/raw/*.f32`（要先錄）。
- `engine/bin/`、`cockpit/tools/`、`alerts/tools/`、`outside/tools/`、`check/tools/`、`recordings/scripts/`：量下載的錄音（音高、響度、倍音、起伏）。

需要 numpy、scipy、Pillow、ffmpeg，在各自的資料夾裡執行。

**狀況**：`ptu.mjs`、`start.mjs`、`contrib.mjs`、`m1.py` 整理後試跑正常，其餘 `NOT_RUN`。錄音沒有附上；freesound 的原檔要登入才能下載，當時量的是試聽檔，所以高頻數字要保守看待。報告中的建議有一部分已做進 `claude/sound-engines`，請以該分支的 WORKLOG 為準。沒有人用真機的耳朵驗證過。
