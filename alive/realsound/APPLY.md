# 改良聲音：之後怎麼放進專案（一個 PR）

依據：`engines.md`、`systems.md`、`controls.md`、`../SOUND.md`。我聽不到聲音；下列都由量測決定。**先等使用者在 `sound-compare.html` 選完，只搬「改良比較好」的項目。**

起點：分支 `claude/eloquent-cori-v86jnz`，lane-radio 已在 `cae2a89` 併入（2026-12-22 時還沒進 main）。本文件已對照這一版的程式。

## 1. 大小

| | 現在 | 改良 |
|---|---|---|
| 檔案 | 16 個，305,511 B | 17 個，268,268 B |
| 變化 | | **-37,243 B**；120 KB/s 下約少 0.3 秒 |

刪除：`starter.mp3`（34,238）、`chime.mp3`（8,272）。新增：`pump.mp3`（15,404）、`button2.wav`（4,930）、`flaplever.wav`（6,032）、`relay-battery.wav`（3,918）。
變小：`relay.wav` 33,582→11,438、`switch.wav`→6,252、`button.wav`→4,488、`lever.wav`→5,370。變大：`ptu.mp3` 11,929→17,598。其餘不變。
新程式約 20 KB 原始碼（壓縮前）。

## 2. 檔案

| 本機（`realsound/`） | 專案 |
|---|---|
| `make/build-audio.sh` | `scripts/build-audio.sh`：把 `ARCHIVE`、`EXTRA`、`OUT` 三個路徑改成專案內的，刪掉「BENCH VERSION」註解 |
| `out/flightgear-audio-source.tar.gz`（349,323 B；5 個未修改的上游 WAV＋授權，同一 commit `fec1ecb`；由 `make/pack-source.sh` 產生） | `public/assets/a320/`，GPL 對應來源，**一定要一起放**。瀏覽器不會下載它。不要改大的那包：`tests/aircraft.test.mjs` 用它的 SHA-256 綁住飛機模型，改了就得重建飛機 |
| `out/a320/*` | `public/audio/a320/`（用腳本重建，不要手抄；`sources.json`、`NOTICE.txt` 也由腳本產生） |
| `make/sound/texture.mjs` | `src/audio-texture.mjs`（純函式，node 可測） |
| `make/sound/beds.mjs` | `src/audio-beds.mjs` |
| `make/sound/rules.mjs` | 併入 `src/audio-samples.mjs`（改回相對匯入） |
| `make/sound.test.mjs` | 併入 `tests/audio.test.mjs` |

`relay-battery.wav` 等檔名與表格鍵的對應見 `rules.mjs` 的 `RECORDINGS`。

## 3. 程式修改

1. `audio-samples.mjs`
   - `SAMPLES` 換成 `RECORDINGS`（加回 `loopStart`／`loopEnd`／`slots`，值取自新的 `sources.json`）。刪除 `starter`、`chime` 檔。
   - `LOOPS` 換成新表。音量改放在每個迴圈的 `gain`，不在取樣上（同一段底噪會用在不同機器）。
   - 每具引擎變成 6 個迴圈；只有音量大於 0 的才會有聲部。機內慢車時每具 3 個（底噪、核心軸、風扇）。
   - `soundForControl` 換成 `clickFor`：依 `motion.kind` 決定，亮度旋鈕中段不出聲，只在兩端止點響（介面要告訴它到底了沒）。
   - `audioEvents` 改送 `relay`／`relayGen`／`relayBattery`／`chime`。
2. `audio-synth.mjs`：只留 `wind`、`gust`、`apron`；`pump`、`gpu`、`rain` 刪除，改由 `audio-beds.mjs`。
3. `audio.mjs`（以合併後的版本為底，已含 `failures`／`retry` 與 `play` 的 `to`）
   - `fetchSample`：解碼後若有 `long` 就呼叫 `longLoop`，若有 `strokes` 就呼叫 `strokes`。用 22,050 Hz 的 `OfflineAudioContext` 解碼，舊瀏覽器不接受時退回 `ctx.decodeAudioData`。一次只做一個（沿用 `queueBed` 的排隊），避免進座艙時卡頓。
   - `startVoice`／`applyLoop`：音量用 `LOOPS[name].gain`；支援 `runUp:[起始倍率, 秒]`（起轉與停轉的音高滑動）與 `fromStart`（PTU 從啟動聲開始放）。
   - `play` 加上延遲：`source.start(t+delay)`；`press(control)` 依 `CLICKS` 排一到三個取樣。按鍵的第二個取樣是放開聲：介面有放開事件時改在那時播，沒有才用固定延遲。
   - 30 ms 防連響改以整組為單位，不以取樣為單位，否則同一組的第二聲會被擋掉。
   - `EARLY`：刪 `starter`，加 `shaft`、`fan`、`startAir`、`burner`、`airflow`；`ESSENTIAL`：加 `button2`、`relayBattery`、`flaplever`、`slide`，`chime` 改為合成。
   - **艙鈴有第二個使用者**：`chatter.mjs` 在機組廣播前呼叫 `audio.play("chime",{rate:.84,…,to})`。改成合成後，`play` 必須也接受合成的單次音、照樣套用 `to` 與 `rate`，並在第一次廣播前就算好。若嫌麻煩，保留 `chime.mp3` 即可，只多 8,272 B，量測上幾乎沒有差別。
4. `code.mjs` 的 `sound` 清單加 `audio-texture`、`audio-beds`。
5. 不在這個 PR：限幅器、語音閃避、艙壁濾波、方位（`../SOUND.md` 第 6 節第 2–4 步）。**限幅器建議先做**，因為同時響的聲部變多。

## 4. 測試

- 搬 `sound.test.mjs` 的 8 項（長循環沒有固定週期且無接縫、同一小段隔最久才再出現、交叉淡接等響、PTU 間隔、啟動時音高只升不降、LEAP 單音頻率、APU 分段、每個控制都有聲音）。
- 修改現有測試：樣本表比對加 `slots`；檢查 NOTICE 說「hydraulic pumps…synthesises」的那一行不再成立，泵已是錄音；`soundForControl` 的預期值；起動機迴圈的檢查改看 `shaft` 與 `startAir`；`chime` 不再是檔案（`tests/audio.test.mjs` 有三處用 `chime.mp3` 測下載失敗與損壞，要換成別的檔；`tests/chatter.test.mjs` 的鈴聲測試要照過）。
- 重建一次並比對 `sources.json` 雜湊（本機連跑兩次結果相同；MP3 位元組會隨 ffmpeg／LAME 版本改變）。`scripts/verify-assets.sh` 加一行檢查新的小來源包；原有五項雜湊不變。`docs/LICENSE-REVIEW.zh-TW.md` 的表也加一行。
- 瀏覽器 smoke；再加一次離線算圖，最壞情境峰值小於 0 dBFS。
- 真機：手機喇叭、耳機、iPhone 靜音鍵。量測不能代替。

## 5. 文件

`docs/MANUAL.zh-TW.md` 第 194 行（引擎、泵與電源車的說明）、`docs/LICENSE-REVIEW.zh-TW.md` 第 20 行、`docs/ARCHITECTURE.zh-TW.md` 的聲音段落、AGENTS.md 的模組清單。介面與手冊要寫明：引擎底噪是 CFM56 錄音，單音是 LEAP-1A 計算後合成，不是實錄；藍泵用黃泵錄音代替。

## 6. 效能

- 長循環計算：電腦上 node 以 44.1 kHz 實測每段 33–70 ms；改 22,050 Hz 約為四分之一（推算）。**手機未量。**
- 記憶體（推算）：8 段錄音循環共約 142 秒，22,050 Hz 約 12.5 MB（48 kHz 解碼會是約 27 MB，所以第 3 點的 22,050 Hz 解碼是必要的）；合成循環（24 kHz，含雨的兩聲道）全部用到時另約 8 MB。太多時先縮短 `long`。
- 0 draw call。

## 7. 量測結果

Chromium 離線算圖量得；「整輪重來」＝循環長度；「同段再現」＝任一段 0.4 秒再次原樣出現（含倒放）的間隔中位數。長循環只是把同一段短錄音切成小段變換次序，**沒有新的內容**：約六到八成的時間，聽到的小段在同一輪內會再出現。整體自我相關（0.07–0.4）會低估這件事，不要拿來當「不重複」的證據。

| 聲音 | 現在 | 改良 |
|---|---|---|
| 起動機音高 | 每 4.5 秒倒退一次（148→約 180 Hz 再跳回） | 核心軸 2 倍音 35→143 Hz，只升不降 |
| 起動機 300 Hz 以上響度（程式內音量） | -43.0 | -34.3 |
| 起動機最突出單音高出附近底噪 | 24–29 dB | 20–25 dB（上游原始錄音 21–29） |
| CFM56 單音（內 4490、264、132；外 5612、6286、220 Hz） | 高出周圍 12–23 dB | 切除後都不到 9 dB |
| 慢車單音 | 同上，屬 CFM56 | 風扇 232／465 Hz、核心軸 195／389／584／779／1168 Hz，高出周圍約 13–25 dB |
| 整輪重來 | 航電 3.9 s、空調 3.4、APU 2.7、引擎 5.0／5.9、襟翼 3.5 | 19、17、18、21／22、17 秒 |
| 同段再現（中位數） | 等於上列長度，每次間隔都相同 | 航電 3.3、空調 2.8、APU 1.7、引擎 3.9／4.2、襟翼 3.0、泵 1.8 秒，間隔不固定 |
| 泵 | 合成 4 s，主音 196／393／587 Hz | 錄音，17 秒一輪；最強單音 375 Hz，最突出的是 1192 Hz（低約 6 dB） |
| 空調 300 Hz 以上響度 | -42.9 | -28.5 |
| 雨的頻譜重心 | 2.7 kHz | 1.1 kHz |
| 電源車緩衝峰值 | +2.1 dBFS | -3.5 dBFS |
| 循環接縫（跳階／一般最大階） | 0.03–0.64 | 0.01–0.85；雨 1.41（雨滴本身就是突波，循環是精確週期） |
| 60 秒情境響度、峰值（程式內） | -23.9 LUFS、-8.1 dBFS | -23.9 LUFS、-8.4 dBFS |

**比較頁的等響不是程式內的音量。** 頁面把兩邊調成一樣大聲（耳機、BS.1770 量法；長聲音差 0.0，短按鍵聲最多差 1.5 LU）。搬進程式後，改良版的實際音量差：

| 項目 | 程式內響度（改良減現在） | 頁面上只算 300 Hz 以上（約等於手機喇叭） |
|---|---|---|
| 起動機 | -5.2 | +13.9 |
| 空調 | +6.6 | +8.8 |
| 雙發慢車，艙內／機外 | -4.4／-3.4 | +0.9／-0.3 |
| 點火到慢車 | -2.6 | +3.6 |
| 電源車 | -4.8 | +3.7 |
| 泵 | -3.4 | -4.3 |
| 旋轉選擇鈕 | +2.3 | 0 |
| 其餘 | 差 1.1 以內 | 差 1.6 以內 |

所以使用者選「改良比較好」後，還要在程式裡再聽一次音量；要改只動 `LOOPS`／`CLICKS` 的 `gain`。

頁面測試（由檔案開啟，只用觸控，390x844 與 844x390 各跑一次）：50 個播放鍵都有聲音，沒有錯誤，沒有對外連線，不會超出畫面，按鈕都在 44 px 以上且沒被底列蓋住；準備中改按別的鍵只會播後一個；答案重新整理後仍在，複製正常。最高峰值 -1.98 dBFS。頁面 692 KB。只在 Chromium 測過，沒有在 iPhone Safari 或真機試過。

已知弱點：起動機的突出程度已量到和上游錄音相近，但仍是合成音，像不像只能由人判斷。

## 8. 授權

- 5 個新增上游檔：2026-12-22 重新下載固定版本 `fec1ecba767c8fffd145337b27012e89c01e3ade` 的 LICENSE、README.copyright.md 與檔案；授權為 GNU GPL 第 2 版，雜湊與研究時相同。GitHub 網頁與提交紀錄在本工作階段打不開（403），所以**單檔的錄製者與原始出處仍不明**，和專案現有檔案相同。
- 個別檔案是否真的是錄音也無從確認；上游沒有逐檔的作者或授權說明（已查 README、README.copyright、LICENSE，以及 AUTHORS、CREDITS、Sounds/README 等常見檔名，後者都不存在）。
- `sound-compare.html` 內含 GPL 第 2 版的聲音與程式。只給使用者自己聽沒有問題；若要公開放上網，要一併提供兩個來源包與 `make/`。
- 沒有使用 Freesound 或其他素材。艙鈴 494 Hz、衰減 29 dB/s 只取自量測事實（freesound.org/s/457922，CC0）。
- LEAP-1A 轉速：EASA TCDS E.110；18 葉風扇：aircraft-commerce（查核時重讀兩份下載檔，3856、16645 rpm 與 18 葉都相符）。
- 估計而未證實：GPU 2000 rpm 六缸、各層相對音量、起動馬達音高、放開聲、LEAP 哪些倍頻聽得到（倍數取自 CFM56 錄音）。
