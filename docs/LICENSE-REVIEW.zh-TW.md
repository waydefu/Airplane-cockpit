# A320 開源資產授權審查

審查日期：2026-11-18；2026-12-22 更新（最佳化模型、機外模型、地勤素材、音效、場景、語音、字型）；2026-12-23 更新（移除標示 GPL v3 的錄音與來源不明的檢查卡）

## 法律與技術判定

| 資產 | 授權與處理 |
| --- | --- |
| FlightGear A320-family 原始模型 | GPL-2.0；允許依授權條款修改、再散布。 |
| radebit 衍生的 cockpit.glb、manifest | THIRD_PARTY_NOTICES 明確標示 FlightGear A320-family 衍生 GPL-2.0 資產；可在保留來源、著作權、完整對應原始資料等義務下匯入。cockpit.glb 自 2026-12-23 起是修改版，只換了一張圖，見下方。 |
| radebit 網站原始碼 | **不採用**；GitHub 儲存庫沒有明確的整體程式碼授權。 |
| FlyByWire A32NX | **不採用程式或資產**；GPL-3.0 與其他權利問題需另外處理。 |
| OpenA3XX Flightdeck | **不採用程式或資產**；GPL-3.0。 |
| Three.js | MIT 授權，固定版本 CDN 載入。 |
| 本專案自行撰寫的網站程式 | GPL-2.0-only。 |
| cockpit.opt.glb／.json | 由上列 GPL-2.0 模型以 scripts/optimize-assets.mjs 產生，仍為 GPL-2.0；上游貼圖在燃油面板左右兩組泵都印成 R TK PUMPS，此處以同一張貼圖的 L 更正左側；修改聲明見 public/assets/a320/NOTICE.txt。 |
| cockpit.surface.bin.gz／.json、surface-detail.bin.gz／.json | 由本專案腳本從上列 GPL-2.0 模型以光線追蹤計算產生，未使用照片或第三方貼圖，授權為 GPL-2.0-only；細節紋理於瀏覽器內以程式產生。 |
| public/assets/aircraft/ | 由對應來源包內的 FlightGear A320-family 機身與 LEAP-1A 模型，以 scripts/build-aircraft.mjs 產生，GPL-2.0。上游的註冊編號、廠商標誌與航空公司圖樣已移除，改用本專案自訂、不代表任何航空公司的塗裝。 |
| public/assets/ground/ | 車輛、人員與貼圖由本專案腳本產生，GPL-2.0-only；腳本即為完整對應來源。字樣以文泉驛正黑與 Liberation Sans 轉成圖形，未散布字型檔。 |
| public/audio/a320/ | FlightGear A320-family 音效剪輯與轉檔，GPL-2.0；空調聲 aircond.mp3 除外，由本專案的 scripts/synth-aircond.mjs 計算，沒有使用錄音，GPL-2.0-only；逐檔來源見該目錄 sources.json。上游整包以 GPL-2.0 發布，沒有另外註明原始錄音者，因此本專案也只能追溯到上游。引擎錄音是 CFM56，不是 LEAP-1A。風聲、機坪、雨聲、電動液壓泵與電源車由瀏覽器合成。 |
| 平板後方的卡片（checklist.png） | 由本專案的 scripts/draw-checklist.mjs 繪製，GPL-2.0-only；文字與編排為自撰，標明「示意 NOT FOR FLIGHT」。字樣以文泉驛正黑與 Liberation Sans 轉成圖形，未散布字型檔。 |
| public/assets/a320/flightgear-audio-source.tar.gz | 第二個對應來源包：同一上游修訂的 5 個未修改 WAV，附授權全文、修訂編號與上游版權說明，GPL-2.0。原來源包沒有這 5 個檔；機外模型綁定原包的雜湊，因此另成一包。站內可下載。 |
| public/audio/atc/ | 自撰腳本，以 Piper 離線合成。使用的語音模型訓練資料為公有領域或 CC0，模型與合成程式均未散布；見該目錄 NOTICE.txt。 |
| public/audio/chatter/ 語音 | 以 Piper 離線合成，模型與合成程式均未散布，沒有使用任何錄音。語音資料為公有領域或 CC0，見該目錄 NOTICE.txt。 |
| public/audio/chatter/ 無線電台詞 | **不屬於本專案的 GPL 範圍**：新聞報導引述的真實通話短句，逐段列出出處，本專案不主張權利。中文翻譯、說明與機組廣播為自撰，GPL-2.0-only。 |
| public/assets/rcss/ 山形 | SRTM、GMTED2010、ETOPO1，公有領域，經 Terrain Tiles on AWS 取得。 |
| public/assets/rcss/ 停放飛機 | FlightGear A320-family，GPL-2.0；航空公司名稱與標誌已移除。 |
| public/assets/rcss/ 其餘 | 本專案自行產生，GPL-2.0-only。未使用 OpenStreetMap、衛星影像或照片。 |
| public/fonts/ B612 | SIL OFL 1.1，授權全文見 public/fonts/OFL.txt。 |
| public/icons/ | 本專案自繪的人工地平儀圖形，GPL-2.0-only。不含任何廠商或航空公司標誌。 |
| public/share/preview.jpg | 本網站自己的 3D 畫面截圖，內容來自上列 GPL-2.0 模型，GPL-2.0；以 scripts/take-screenshots.mjs 重拍。 |
| Basis Universal 貼圖解碼器 | Apache-2.0，執行時由固定版本 CDN 載入，本專案不散布；見下方風險。 |
| 真機照片、手冊、微軟模擬器畫面 | 只作事實與外觀觀察，未複製文字、圖片、貼圖、模型或程式。 |

## 固定來源

- 模型來源 repository：https://github.com/legoboyvdlp/A320-family
- 原始 FlightGear 來源修訂：fec1ecba767c8fffd145337b27012e89c01e3ade
- GLB 轉換檔及署名記錄：https://github.com/radebit/flight-simulator/tree/b2afd173081aea5db00031baa1003aa7c46a789a/public/models/a320
- 上游的原始檔案（修改前）SHA-256：flightgear-source.tar.gz `575e1c38d2d3d0a44402fbc6f8705fbd723e18d667dde692fb9bae59ec9a348d`、cockpit.glb `88ff24458c02be20f2038451681959bfeb95dada38f743dd29040b23a3b219e2`
- 上游第三方聲明：https://github.com/radebit/flight-simulator/blob/b2afd173081aea5db00031baa1003aa7c46a789a/THIRD_PARTY_NOTICES.md

## 已匯入模型檔案及 Git blob SHA 校驗值

| 檔案 | 預期 Git blob SHA-1 |
| --- | --- |
| cockpit.glb | 96e8edd4575fdcc25d477836942c68d2c939f0be（修改版） |
| cockpit-manifest.json | e6aad61c33116bb8e8bbfac11e7b03fff5c4c2d3 |
| flightgear-source.tar.gz | 5575fd7d30f1460e0646f75c294ee6257f8c046a（修改版） |
| flightgear-audio-source.tar.gz | 3554784ecd1a0a06efc45a4b6e639953c60d44f4（2026-12-22 增加，由本專案自上游修訂打包） |
| LICENSE.txt | 23cb790338e191e29205d6f4123882c0583ef8eb |
| NOTICE.txt | d2597b2d8f60b5661fb8f7cd9b165e44758ed230（本專案增補修改聲明後的現行版本） |

2026-11-18 匯入時，GitHub Actions 先以 git hash-object 逐項比對再提交；那個流程已刪除，因為再執行一次會把移除的項目帶回來。模型需和授權全文、原始 AC3D 與貼圖、修改聲明及轉換腳本一起提供，符合 GPLv2 對對應來源的義務。網站提供同站來源下載連結。

## 2026-12-23 移除與替換的項目

| 項目 | 原因 | 處理 |
| --- | --- | --- |
| Sounds/SASA/A320_aircond.wav | 檔案自己的標籤寫「Licensed under GPL v3」，上游整包只寫 GPL-2.0；兩者不相容 | 從來源包移除；空調聲改為自行合成 |
| Sounds/Cockpit/crc.wav | 標籤寫「GPL v3」；本網站從未使用 | 從來源包移除 |
| Models/FlightDeck/res/checklist.png | 看起來是真實紙本檢查卡的掃描，沒有註明來源 | 來源包與 cockpit.glb 都換成自繪的卡片 |

- 做法：`scripts/clean-sources.mjs` 讀取上游的來源包（核對 SHA-256），去掉與替換上列項目，再用來源包內上游自己的轉換腳本重做 cockpit.glb。來源包內的 CHANGES.txt 依 GPL-2.0 第 2a 條寫明修改內容與日期。
- 核對：其餘 112 個檔案逐位元相同。同一支轉換腳本用未修改的來源包，可以做出與上游逐位元相同的 cockpit.glb；修改版只有那一張圖不同。
- 重建：cockpit.opt.glb 只有 small-parts 這張合併小圖不同，外形與其他圖片逐位元相同。機外模型由相同的輸入重做，aircraft.glb 逐位元相同，只有 aircraft.json 記錄的來源雜湊改變。
- 舊檔案仍在本儲存庫的 git 歷史裡。
- 測試 `tests/licence-tags.test.mjs` 會拒絕任何標示 GPL v3 的公開音檔或來源包檔案，並確認上列項目沒有回來。

### 同時檢查其他檔案的結果

讀了來源包全部錄音與圖片的標籤，看過全部 73 張圖片，也讀了所有公開音檔的標籤。沒有其他檔案標示 GPL v3、創用 CC、非商業或保留所有權利。以下項目留著，但值得知道：

| 項目 | 看到什麼 | 是否用在網站 |
| --- | --- | --- |
| fd_other.png | 旋鈕蓋與側窗把手上有舊版 Airbus 圓形標誌（商標，不是著作權授權涵蓋的範圍）；另有一個燈具像是照片 | 是，六個小零件 |
| fd_other.png 的標籤貼紙 | 虛構編號的設備標籤與羅盤修正卡，是電腦繪製，不是掃描 | 是 |
| pedal_2.png、cpit_6.png、doors.png | 踏板、滅火器壓力表、艙門告示像是照片，沒有註明來源 | 否，只在來源包 |
| A320neo.png、SAS-fuselage.png、SAS-engine.png | Airbus、LEAP 與 SAS 的名稱和塗裝（商標） | 否，只在來源包 |
| 七張圖的標籤「Author: Ulead Systems, Inc.」 | 是繪圖軟體自動寫入的公司名稱，不是作者 | 部分 |
| 十個沒有標籤的錄音 | 客艙、襟翼、APU、引擎、起動機、鐘聲、旋鈕等；只能追溯到上游整個專案 | 大部分 |
| airbus_ptu.wav | 標籤：Jonathan Redpath（上游作者之一），「EZY A319 PTU」 | 是 |
| pushbutton.wav、detenta.wav | 標籤：「GPL 2.0+」；ThorstenB 2010「FlightGear」。與 GPL-2.0 相容 | 是 |

## 2026-12-22 縮小下載量時重建的檔案，待人工複核

來源檔（cockpit.glb、cockpit-manifest.json、flightgear-source.tar.gz、LICENSE.txt）沒有改動，也沒有加入新的來源、套件或授權。NOTICE.txt 只補上新的壓縮方式與檔名。

| 檔案 | 改變的內容 |
| --- | --- |
| cockpit.opt.glb／.json | 圖片重新編碼（同樣是 UASTC、同樣大小）；外形改用本專案的壓縮格式。頂點位置、法線、三角形、印刷文字的貼圖座標與前一版逐位元相同；只有重複鋪排的地毯等貼圖座標取整，誤差最多 1/32 個貼圖像素。 |
| cockpit.surface.bin.gz／.json | 換排列與壓縮方式，取代 cockpit.surface.bin。數值依現在的旋鈕位置重算：約 0.18% 的位元組不同，幾乎都在三個慣導旋鈕（後來多了 ATT 位置）與它們周圍。 |
| surface-detail.bin.gz／.json | 依新模型重算；反射圖約 0.03% 的位元組不同。 |
| aircraft.glb／.json | 圖片重新編碼，外形逐位元相同。 |
| ground.glb／.json | 圖片與外形逐位元相同，只換壓縮方式。 |

重建方法：`node scripts/rebuild-models.mjs`，工具與版本不變。新增的腳本 glb.mjs、pictures.mjs、repeat-blocks.mjs 為本專案自行撰寫，GPL-2.0-only。

## 風險與限制

- 2026-11-18 資產匯入 Actions 成功。五項資產與最佳化模型的校驗已納入 CI 及正式部署；本地資產缺失禁止發布，不再回退到外部模型。原始來源包的重建驗證由既有驗收報告提供，並非本次重新執行。
- 現成模型的個別材質、原始作者來源與版權聲明應在匯入後再次人工審查。
- 尚未驗證真實手機效能。
- GPLv2 下模型與原始資料的相同位置可取得性非常重要；不能只提供未經核對的上游主分支連結。
- Basis Universal 解碼器採 Apache-2.0，自由軟體基金會認為該授權與 GPL-2.0-only 不相容。本專案未將它併入或散布，它在獨立的 Web Worker 中執行，只以訊息交換貼圖資料。這是工程上的隔離做法，是否足夠屬法律判斷；若要完全排除疑慮，專案著作權人可為自撰程式加上例外條款，或改用不需解碼器的貼圖格式。
- 無線電引句：美國聯邦職員的職務發言在美國不受著作權保護（17 USC 105），但沒有逐一查證每位管制員的身分；機組的發言不適用這一條。引用的是簡短、功能性的句子並附來源；是否完全符合台灣著作權法第 52 條的合理引用目的，沒有定論。有人要求移除時，刪掉該段資料與音檔即可。
- 這份工程審查不是律師正式法律意見。

## 授權參考

- https://www.gnu.org/licenses/old-licenses/gpl-2.0.html
- https://www.gnu.org/licenses/gpl-faq.html
