# 各位置該多大聲

`REPORT.zh-TW.md`：真機在座艙、機翼旁、引擎旁等處的 dB(A)、和網站的差距、建議值與計算方法。

在 `report/` 裡：

    node levels.mjs <程式>/src weights.json     # 每個位置與狀態的 LUFS
    node plan.mjs   <程式>/src weights.json     # 建議規則和現況比較
    node table.mjs  <程式>/src weights.json     # 報告用的表
    node dump.mjs … ; node check.mjs …          # 用瀏覽器量每個聲音、核對計算，要 Playwright

`<程式>` 要含 `loudness-logic.mjs`，也就是 `claude/sound-engines` 之後的版本。`weights.json` 是 `dump.mjs` 量出的每個聲音的響度，聲音檔換了就要重量。

**狀況**：`plan.mjs`、`table.mjs` 整理後試跑正常；`levels.mjs` 能執行，單獨執行不印東西，給其他程式引用；其餘 `NOT_RUN`。報告自己註明：座艙慢車的 72.5 dB(A) 是計算加推估；沒有人在手機上聽過。
