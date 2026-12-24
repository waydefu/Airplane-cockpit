# 聲音的空間感

`REPORT.zh-TW.md`：方向、距離、機身遮擋、殘響、手機喇叭能放出什麼，以及建議做法。

- `ours/`：網站現在的狀態。`gains.mjs` 算每個視角的音量並寫出 `gains.json`（`bearing.mjs`、`check*.mjs`、`an.py` 要先有它）；`dump.mjs` 用瀏覽器匯出聲音。
- `report/`：建議做法的試算。`plan.py` 要五個參數：近處距離、引擎、噴流、APU、電源車的音量。
- `levels/`、`levels-check/`、`spaces/`、`check-space/`：從公開資料推算距離衰減、遮擋、回音，以及獨立複算。
- `mix-trial/mix-trial.patch`：把建議試做在 `src/mix-logic.mjs` 與它的測試上，基底是 `15a6609142a7888d6aa91f66ca0a3157615f3522`。只是試作，已確認能套用，**沒有進任何分支**；`claude/sound-engines` 後來另有自己的寫法。

**狀況**：`gains.mjs`、`bearing.mjs`、`spaces/calc/a.mjs`、`levels/scripts/levels.mjs` 整理後試跑正常；其餘 `NOT_RUN`。
