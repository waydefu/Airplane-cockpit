# 機外燈光與外觀的研究

`REPORT.zh-TW.md`：形狀已相當準，差在「光」和「漆」；含真機事實、來源、建議做法與順序。表中 `ext/audit/*.jpg` 是當時拍的畫面，沒有附上，可用 `audit/shots*.mjs` 重拍（要 `film/stage.mjs` 與埠 8126 的網站）。

- `plan/`：`numbers.mjs <程式資料夾>` 算報告裡的燈光數字；`lens*.mjs`、`charts.mjs`、`glb.mjs` 查燈罩為什麼是錯的顏色。
- `shape/code/`、`check-shape/`：量上游模型的尺寸、艙門、輪胎、引擎，讀 `tarcmp/new`（`layout.sh` 會準備）。
- `surface/`、`check-surface/`：漆的光澤度換算粗糙度。
- `technique/`、`technique-check/`：光暈閃爍與著色器的試算。

**狀況**：`numbers.mjs`、`measure.py`、`h.mjs`、`b.mjs` 整理後試跑正常，其餘 `NOT_RUN`。報告的建議在整理時還沒有看到對應的分支。
