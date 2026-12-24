# 錄下網站的聲音並比較版本

- `render.mjs <base|snd|work> <場景,…|all>`：用頁面自己的播放程式錄場景，存成 `raw/<版本>-<場景>.f32`（48 kHz 雙聲道）和 `.json`。埠：base 8138、snd 8139、work 8140。需要該版本的 `tests/sound-bench.mjs`，只有 `claude/sound-engines` 之後有。
- `lev.py`（響度，其他程式共用）、`table.py`（各視角音量表）、`dyn.py`（最快的音量上升）、`speech.py`（講話蓋不蓋得過）、`spec.py`、`prof.py`、`motor.py`、`eng.py`、`fit.py`（頻譜、襟翼馬達、引擎、濾波器擬合）。環境變數 `W=base,snd` 選要比的版本。
- `clips.py`：做前後對照的試聽檔。
- `ptu.mjs <程式資料夾>`：各種操作下 PTU 跑多久。
- `browsers.sh`、`one.sh`、`rest.sh`、`unit.sh`、`full.sh`、`trace.sh`：聲音相關測試的捷徑；部分會在測試資料夾暫時產生檔案。

**狀況**：`ptu.mjs` 整理後試跑正常，其餘 `NOT_RUN`。先錄 `raw/` 才能跑 Python 的部分。
