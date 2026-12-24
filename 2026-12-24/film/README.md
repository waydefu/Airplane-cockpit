# 宣傳片「甦醒」

A320 從冷艙到早晨出發的短片。最終版是第五版：98 秒、1920×1080、每秒 24 格。畫面都從網站自己的 3D 場景一格一格畫出來，再調色、剪接。影片檔不在這裡。

- `A320-甦醒-文案.md`：各平台的發佈文字、授權標示、片中字幕。
- `filmsrc-patch/film-only.patch`：影片專用的程式修改，**不要合併進網站**。基底是 `2a48198400aec8ff3d594f42f11ec3890872b6b0`。內容：為影片誇大的引擎熱氣與晃動（`src/haze.mjs`、`haze-logic.mjs`，來自 `backup/haze`，差 9 行）、APU 排氣口蓋、地勤固定不動。已確認能乾淨套用，結果和拍攝時的程式相同。

## 流程

1. **拍機外**：`shootNN.mjs test|full 鏡頭…`，鏡頭寫在 `shotsNN.mjs`。97／98 用 `stage.mjs`（網站 `step7`，埠 8126），100 用 `stage-g.mjs`，101 用 `stage-h.mjs`（`filmsrc`，埠 8131）。環境變數 `SETTLE`、`CALM`、`LAST`、`WARM`、`MOST`、`FZ`；`face` 用 `SETTLE=35.4 CALM=.8`。
2. **拍座艙**：`deck96.mjs`～`deck99.mjs`，經 `deck.mjs` 真的按下頁面上的開關。
3. **調色**：`gradeNN.py 鏡頭 亮度 彩度 冷色 格號,格號…`。
4. **聲音**：`mix96.py`（音樂，用 `join.py`）→ `sfx101.mjs`（網站的聲音）→ `clicks101.py`（開關聲）→ `join101.py` → `score101.wav`。
5. **字卡**：`cards101.mjs`。
6. **剪接**：`cut101.py`，環境變數 `OUTFILE`、`BEACON`；`finish101.sh` 是最後一次的指令。
7. **檢查**：`chk/sync101.py` 量開關聲和畫面差多少；`sheet101.py` 做縮圖總表；`level.py`、`check60.py` 看音量與畫面。

## 最終版用了哪些畫面

| 調色後資料夾 | 鏡頭 | 調色程式 | 參數在 |
| --- | --- | --- | --- |
| `done` | dark、screens、eng | `grade60.py` | `g96.sh`、`g96b.sh` |
| `done7` | wheel、bat、ext、irs、pfd、navsw、nav、apusw、pumps、beaconsw、ewd、fan、master1、alive、lightsw | `grade97.py`、`grade99.py` | `g97.sh`、`ga.sh`、`gb.sh`、`g99t.sh` |
| `done8` | sleep、man、beacon、fire、face | `grade100.py`、`grade101.py` | `g100.sh` |
| `done9` | dawn、hot、day、apuout | `grade102.py`、`grade103.py` | `finish101.sh`（day、apuout） |

`done9` 的 dawn 與 hot、`done7` 的 lightsw 沒有留下確切參數；可從 `g100.sh` 裡 dawn 的 `1.4 1.12 0` 試起。

## 需要什麼

- 音樂：Scott Buckley 的「Vanguard」與「Titan」，www.scottbuckley.com.au，**CC BY 4.0**，發佈時必須標示。作者要求使用它的作品**不要送進 YouTube Content ID 這類音訊指紋系統**。放在 `web/vanguard.mp3`（9,385,461 bytes）、`web/titan.mp3`（7,034,419 bytes）。
- 字型：npm 的 `@fontsource/noto-serif-tc` 5.3.2，解開到 `font/package`。
- 開關聲：網站自己的 FlightGear 來源檔，`layout.sh` 會解到 `own/`。

## 已知狀況

- 全部重拍要數小時（軟體繪圖一格約 1～3 秒）。
- 第二版量過同步：多數開關聲與畫面差 0.05 秒以內；APU 主開關與啟動、引擎模式、第二具引擎、鼻輪燈的比對很弱或沒有對上。
- 一份響度紀錄（沒寫是哪一版）：−13.2 LUFS、真峰值 −0.9 dBFS、LRA 8.7。
- `storyboard.mjs`、`score.py`、`scout*.mjs`、`shots96.mjs` 是較早版本用的。
