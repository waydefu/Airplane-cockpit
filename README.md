# 工作筆記（不併入 main）

每條線的計畫、結果、陷阱與量測工具，2026-12-23 交接時的樣子。先讀 main 的 `docs/HANDOVER.zh-TW.md`；兩邊不同時以 HANDOVER 為準。

- `WORK` 是當時的工作資料夾，已經不存在；程式分支在 `backup/*`，圖片與影片在使用者的私人雲端硬碟。
- 內部筆記多半是英文，數字後面的 `lane/…` 是當時的分支名稱，對照 HANDOVER 的備份分支表。

**`2026-12-28/`**：最近一次收工，先讀裡面的 `README.md`。接駁車、手機的中文字型、光與內裝的樣品都做到一半。

**`2026-12-24/`**：當天下午換新聊天時加上的，先讀裡面的 `README.md`。有宣傳影片的拍攝與剪接程式（`film/`）、聲音與外觀的研究報告、複查結果、全流程研究的原始報告（`flow-research/`）、起飛的小工具（`takeoff-tools/`）。

| 順序 | 線 | 先讀 | 再讀 |
| --- | --- | --- | --- |
| 1 | 手機介面與 3D 操作 | `lanes/INTEGRATE4.md`（給後面各線的陷阱） | |
| 2 | 替換素材、倉庫治理（已接好，在 `backup/step2`，下面兩份只供查閱） | `clean/RESULT.md`、`governance/REPORT.md` | `governance/LABEL-PLAN.md`、`GAPS.md` |
| 3 | 倍速與等到完成 | `takeoff/RELEASE1.md` | |
| 4 | 機外與松山 | `surround/RESULT.md`（最後一節是接法） | `surround/SURROUND.md`、`lanes/INTEGRATE-OUTSIDE.md` |
| 5 | 起飛 | `takeoff/WAVE-C.md`（下一波 P6b、P7b、P8、P9b） | `takeoff/PLAN.md`、`tug/` |
| 6 | 儀表質感／震動與聲音 | `look/RESULT.md`／`senses/RESULT.md` | `look/LOOK.md`、`senses/*-STAGES.md` |
| 7 | 天空與雲 | `sky/CLOUDS.md`（雲量、種類、高度，必須遵守）、`sky/CLOUD-REFERENCES.md`（找照片量測的結果） | `sky/RESULT.md`、`sky/TARGET.md`、`sky/score/` |
| 8 | 熱浪／雨／座艙重複使用 | `haze/HAZE.md`／`effects/water/RESULT.md`／`reuse/RESULT.md` | `phone-results/`、`effects/TARGET.md` |
| 之後 | 行李車、城市與輕量場景、音效研究 | `baggage/PLAN.md`、`alive/world/`、`alive/realsound/` | |

`takeoff/film2/` 是錄影片的程式，路徑要先改。`tools/flock-stand-in.py` 是當時的排隊程式，以後用 main 的 `scripts/dev/browser-turn.py`。

`tools/browser-pool/`：本機一次跑四個瀏覽器測試，用法在 `pool.sh` 開頭；環境準備照 HANDOVER 的「本機跑瀏覽器測試」。

雨與座艙重複使用的測試頁原始碼：`effects/water/src`（雨的著色器在 `src/water/`、`src/weather/`）、`reuse/src`（做法在 `keeper.mjs`、`ways.mjs`），打包程式在各自的 `tools/build.mjs`。雨的測試頁還要 `effects/water/src/city/data.mjs`（城市資料），只放在私人雲端硬碟的「K 雨與座艙重複使用的原始碼」。
