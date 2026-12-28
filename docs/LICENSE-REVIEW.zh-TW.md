# A320 開源資產授權審查

審查日期：2026-11-18；2026-12-22 更新（最佳化模型、機外模型、地勤素材、音效、場景、語音、字型）；2026-12-23 更新（移除標示 GPL v3 的錄音與來源不明的檢查卡）；2026-12-24 更新（三段音效錄音改為計算，少 3 個檔案）

## 法律與技術判定

| 資產 | 授權與處理 |
| --- | --- |
| FlightGear A320-family 原始模型 | GPL-2.0；允許依授權條款修改、再散布。 |
| radebit 衍生的 cockpit.glb、manifest | THIRD_PARTY_NOTICES 明確標示 FlightGear A320-family 衍生 GPL-2.0 資產；可在保留來源、著作權、完整對應原始資料等義務下匯入。cockpit.glb 自 2026-12-23 起是修改版，只換了一張圖，見下方。 |
| radebit 網站原始碼 | **不採用**；GitHub 儲存庫沒有明確的整體程式碼授權。 |
| FlyByWire A32NX | **不採用程式或資產**；GPL-3.0 與其他權利問題需另外處理。 |
| OpenA3XX Flightdeck | **不採用程式或資產**；GPL-3.0。 |
| public/vendor/three-0.186.1/ | three.js 的核心與本站用到的附加模組，MIT。由 npm 套件以 scripts/build-three.mjs 縮小。核心是**修改版**：去掉了 `CatmullRomCurve3`（見下方），其他檔案沒有其他修改；來源與雜湊在 three.json。內含 earcut 3.0.2（ISC）、ktx-parse（MIT）、zstddec（MIT）與其中的 Zstandard 解碼器（BSD 3 條款，另可選 GPL-2.0）、meshoptimizer 1.1（MIT），都與 GPL-2.0 相容。核心裡有幾個函式另有出處，逐項見下方「three.js 核心裡註明的出處」；聲明在該目錄 LICENSE 與 NOTICE.txt。 |
| three.js 的繪圖程式 build/three.module.js | 套件標示 MIT，但其中幾段著色器照抄或改寫自 Apache-2.0 的專案；執行時由固定版本 CDN 載入，本專案不散布，等維護者決定，見下方風險。 |
| 本專案自行撰寫的網站程式 | GPL-2.0-only。 |
| cockpit.opt.glb／.json | 由上列 GPL-2.0 模型以 scripts/optimize-assets.mjs 產生，仍為 GPL-2.0；上游貼圖在燃油面板左右兩組泵都印成 R TK PUMPS，此處以同一張貼圖的 L 更正左側；修改聲明見 public/assets/a320/NOTICE.txt。 |
| cockpit.surface.bin.gz／.json、surface-detail.bin.gz／.json | 由本專案腳本從上列 GPL-2.0 模型以光線追蹤計算產生，未使用照片或第三方貼圖，授權為 GPL-2.0-only；細節紋理於瀏覽器內以程式產生。 |
| public/assets/aircraft/ | 由對應來源包內的 FlightGear A320-family 機身與 LEAP-1A 模型，以 scripts/build-aircraft.mjs 產生，GPL-2.0。上游的註冊編號、廠商標誌與航空公司圖樣已移除，改用本專案自訂、不代表任何航空公司的塗裝。 |
| public/assets/ground/ | 車輛、人員與貼圖由本專案腳本產生，GPL-2.0-only；腳本即為完整對應來源。字樣以文泉驛正黑與 Liberation Sans 轉成圖形，未散布字型檔。 |
| public/audio/a320/ | FlightGear A320-family 音效剪輯與轉檔，GPL-2.0；空調聲 aircond.mp3 除外，由本專案的 scripts/synth-aircond.mjs 計算，沒有使用錄音，GPL-2.0-only；freesound 的錄音只用來量數字，沒有放進網站或儲存庫；逐檔來源見該目錄 sources.json。上游整包以 GPL-2.0 發布，沒有另外註明原始錄音者，因此本專案也只能追溯到上游。引擎錄音是 CFM56，不是 LEAP-1A。風聲、機坪、雨聲、電源車、空調氣流、座艙內引擎聲、襟翼馬達與客艙鐘聲由瀏覽器合成。 |
| 平板後方的卡片（checklist.png） | 由本專案的 scripts/draw-checklist.mjs 繪製，GPL-2.0-only；文字與編排為自撰，標明「示意 NOT FOR FLIGHT」。字樣以文泉驛正黑與 Liberation Sans 轉成圖形，未散布字型檔。 |
| public/assets/a320/flightgear-audio-source.tar.gz | 第二個對應來源包：同一上游修訂的 5 個未修改 WAV，附授權全文、修訂編號與上游版權說明，GPL-2.0。原來源包沒有這 5 個檔；機外模型綁定原包的雜湊，因此另成一包。站內可下載。 |
| public/audio/atc/ | 自撰腳本，以 Piper 離線合成。使用的語音模型訓練資料為公有領域或 CC0，模型與合成程式均未散布；見該目錄 NOTICE.txt。 |
| public/audio/tower/ | 流程中的塔台許可（示意）。台詞自撰，沒有引用新聞或真實通話；合成方式與語音模型和 atc/ 相同，見該目錄 NOTICE.txt。 |
| public/audio/crew/ | 機組、座艙長與耳機員的對話、起飛喊話與檢查單（示意）。台詞自撰，沒有抄自手冊或任何錄音；語音模型為 cori、john（公有領域）與 joe、mike（CC0），見該目錄 NOTICE.txt。 |
| public/audio/chatter/ 語音 | 以 Piper 離線合成，模型與合成程式均未散布，沒有使用任何錄音。語音資料為公有領域或 CC0，見該目錄 NOTICE.txt。 |
| public/audio/chatter/ 無線電台詞 | **不屬於本專案的 GPL 範圍**：新聞報導引述的真實通話短句，逐段列出出處，本專案不主張權利。中文翻譯、說明與機組廣播為自撰，GPL-2.0-only。 |
| public/assets/rcss/ 山形（pano-*，真實地面失敗時才用） | SRTM、GMTED2010、ETOPO1，公有領域，經 Terrain Tiles on AWS 取得。 |
| public/assets/rcss/ 停放飛機 | FlightGear A320-family，GPL-2.0；航空公司名稱與標誌已移除。 |
| public/assets/rcss/ 其餘 | 本專案自行產生，GPL-2.0-only。未使用 OpenStreetMap、商用地圖或照片，也沒有收錄任何衛星影像；機場配置只取用公開圖面的位置數值，未複製圖面。 |
| public/assets/rcss/ 與 scripts/surroundings.mjs 的機場周圍（國道、街道、橋梁、地下道、河岸、公園、房屋一般高度、顏色） | 由下表資料讀出位置與數值，簡化後重新繪製。政府資料採政府資料開放授權條款－第1版：每一項都要照附件「顯名聲明」的格式署名，未署名視為自始未取得授權；署名全文寫在該目錄 NOTICE.txt、網頁「授權與來源」與 docs/REFERENCES.zh-TW.md，都不能刪。第四條第二項：與 CC BY 4.0 相容。其餘兩項為 CC BY 4.0。條款與各資料頁於 2026-12-23 重新打開核對。沒有使用任何軍事設施的資料。這不是法律意見。 |
| public/assets/sky/ | 本專案自行產生的雲與天空，GPL-2.0-only；`scripts/sky/` 即為完整對應來源。沒有使用照片、衛星影像、天氣資料或別人的程式；大氣計算的方法來自公開文獻，程式自撰。 |
| public/scenery/taiwan/ 高程，臺北市、新北市、基隆市 | 內政部 2026 年版 20 公尺 DTM（https://data.gov.tw/dataset/178729 ），採政府資料開放授權條款－第1版。條款第三條第二項：衍生物也要照附件「顯名聲明」的格式署名，未署名視為自始未取得授權；署名寫在該目錄 NOTICE.txt、index.json 與網頁的「授權與來源」，三處都不能刪。第四條第二項：與 CC BY 4.0 相容，依 CC BY 4.0 利用即符合本條款；與 GPL-2.0 並存的依據因此和下一列的 CC BY 4.0 相同。條款於 2026-12-23 重新打開核對。原始檔由專案所有人從政府網站下載，沒有放進儲存庫。這不是法律意見。 |
| public/scenery/taiwan/ 高程，其他地區 | SRTM（空白處含 GMTED2010、ETOPO1），公有領域，經 Terrain Tiles on AWS 取得。實際使用的來源以該目錄 NOTICE.txt 與 index.json 為準。 |
| public/scenery/taiwan/ 顏色、土地類別、海陸與河道 | ESA WorldCover 2020、2021 的 Sentinel-2 年度合成圖與 2021 v200 土地類別，CC BY 4.0，須署名並註明修改。自由軟體基金會列 CC BY 4.0 與 GPL 相容（2026-12-22 首次查閱；同日第二次與 12-23 都無法開啟，公開前再確認一次）。 |
| 不採用的地面資料 | Copernicus GLO-30（義務往下傳，與 GPL-2.0 的關係不明）、社群轉製的 terrain-rgb 圖磚、EOX 2018 年以後的合成圖（CC BY-NC-SA）、OpenStreetMap 系列（ODbL）、Google 資料。`tests/land-data.test.mjs` 會檢查。 |
| public/fonts/ B612 | SIL OFL 1.1，授權全文見 public/fonts/OFL.txt。 |
| public/icons/ | 本專案自繪的人工地平儀圖形，GPL-2.0-only。不含任何廠商或航空公司標誌。 |
| public/share/preview.jpg | 本網站自己的 3D 畫面截圖，內容來自上列 GPL-2.0 模型，GPL-2.0；以 scripts/take-screenshots.mjs 重拍。 |
| Basis Universal 貼圖解碼器 | Apache-2.0，執行時由固定版本 CDN 載入（cdn.jsdelivr.net，連不上時 unpkg.com，兩邊核對同一組雜湊），本專案不散布；見下方風險。 |
| 真機照片、手冊、微軟模擬器畫面 | 只作事實與外觀觀察，未複製文字、圖片、貼圖、模型或程式。 |

### 機場周圍資料的署名

`tests/surroundings.test.mjs` 會檢查這些文字也在 NOTICE.txt、網頁與 docs/REFERENCES.zh-TW.md。

| 用途 | 資料頁 | 必要的署名 |
| --- | --- | --- |
| 國道 1 號主線與兩側高架橋的位置 | https://data.gov.tw/dataset/73232 | 內政部國土測繪中心 2026 國道及省道（含快速公路以上等級）道路中線 1151110 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license |
| 國道 1 號主線的路面高度，並核對位置 | https://data.gov.tw/dataset/95016 | 交通部高速公路局 2024 國道百公尺里程樁 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license |
| 由里程樁高度換算路面高度 | https://data.gov.tw/dataset/178729 | 內政部 2026 2026年版全臺灣20公尺網格數值地形模型DTM資料 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license |
| 街道的位置與寬度 | https://data.gov.tw/dataset/156810 | 臺北市政府工務局新建工程處 2025 臺北市寬度超過8公尺道路GIS圖資 2025-09 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license |
| 橋梁的位置、長度與寬度 | https://data.gov.tw/dataset/145817 | 臺北市政府工務局新建工程處 2026 臺北市橋梁資訊 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license |
| 復興北路地下道 | https://data.gov.tw/dataset/128938 | 臺北市政府工務局新建工程處 2026 臺北市隧道資訊 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license |
| 復興北路地下道 | https://data.gov.tw/dataset/128939 | 臺北市政府工務局新建工程處 2026 臺北市地下道資訊 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license |
| 堤防以內的範圍 | https://data.gov.tw/dataset/121642 | 臺北市政府工務局水利工程處 2026 臺北市河川區域線 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license |
| 河濱公園的範圍 | https://data.gov.tw/dataset/143902 | 臺北市政府工務局水利工程處 2026 臺北市河濱公園 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license |
| 堤防以內的範圍 | https://data.gov.tw/dataset/121985 | 臺北市政府工務局水利工程處 2026 臺北市堤防起迄點位資料集 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license |
| 新市區較高樓房的樓層數，抽樣 | https://data.gov.tw/dataset/151936 | 臺北市建築管理工程處 2026 臺北市建築執照套繪圖 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license |
| 河岸線，以及鋪面、草地與河水的顏色 | https://esa-worldcover.org/en/data-access | © ESA WorldCover project 2020, 2021 / Contains modified Copernicus Sentinel data (2020, 2021) processed by ESA WorldCover consortium. CC BY 4.0 |
| 各區房屋的一般高度 | https://registry.opendata.aws/ghs-built-h/ | GHS-BUILT-H R2023A © European Union, European Commission, Joint Research Centre. CC BY 4.0 |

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
| A320neo.png、SAS-engine.png | Airbus、LEAP 與 SAS 的名稱和塗裝（商標） | 否，只在來源包 |
| SAS-fuselage.png、engine-leap1a.png | SAS 的名稱與塗裝、LEAP 的標牌（商標） | 是，停放飛機的底圖；名稱與標牌塗掉後才用，見 2026-12-25 的更正 |
| 七張圖的標籤「Author: Ulead Systems, Inc.」 | 是繪圖軟體自動寫入的公司名稱，不是作者 | 部分 |
| 十個沒有標籤的錄音 | 客艙、APU、機外引擎、旋鈕等；襟翼、座艙內引擎與鐘聲自 2026-12-24 起改為自行計算，來源包仍保留原檔；只能追溯到上游整個專案 | 大部分 |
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

## 2026-12-23 機外模型修正尺寸並接上活動件時重建的檔案，待人工複核

來源檔沒有改動，也沒有加入新的來源、套件或授權；尺寸的出處在 `docs/REFERENCES.zh-TW.md`，只引用數字，沒有複製圖文。

| 檔案 | 改變的內容 |
| --- | --- |
| aircraft.glb／.json | 由同一份 FlightGear 原始檔重建：引擎、起落架、輪胎、尾翼、鯊鰭小翼等移到公布尺寸，外側縫翼分成每側四片，起落架、舵面與反推成為可動的部件；仍是 GPL-2.0，用同一種壓縮格式。 |
| public/assets/aircraft/NOTICE.txt | 修改聲明補上以上各項。 |

重建方法：`node scripts/rebuild-models.mjs outside hashes`，工具與版本不變。`scripts/aircraft/` 新增的 dimensions.mjs、nose.mjs、parts.mjs、round.mjs 與 `scripts/render-closeups.mjs` 為本專案自行撰寫，GPL-2.0-only。

## 2026-12-23 真實地面與市區圖，待人工複核

新增的資料來源與授權見上表；沒有加入新的程式套件。檔案直接取自地面的分支，併入時沒有重新產生。

| 檔案 | 內容 |
| --- | --- |
| public/scenery/taiwan/*.land、index.json、NOTICE.txt | 27 個地面塊檔與清單，由 scripts/build-land.mjs 產生。index.json 與 NOTICE.txt 的雜湊在 scripts/verify-assets.sh；各塊檔的 SHA-256 在 index.json，同一支腳本逐一核對。 |
| public/assets/rcss/city-*.ktx2 | 原本遠山圖裡的市區、樹木與停放飛機，去掉山與地面後另存三張。由 scripts/build-terrain.mjs 產生，GPL-2.0；只用高度資料判斷哪些樓房被山擋住。 |
| public/assets/rcss/manifest.json、NOTICE.txt | 補上這三張圖。 |
| public/assets/rcss/ground-color.ktx2、apron.ktx2 | 2026-12-24 用同一支程式、同樣的資料重新產生，只改了存放顏色的方式（不含水泥的顏色）。來源與授權不變。 |
| public/assets/rcss/ground-color.ktx2、apron.ktx2 | 2026-12-27 用同樣的資料重新產生，加上使用痕跡（`scripts/apron-wear.mjs`，本專案自己算的，GPL-2.0）：板塊與修補、胎痕、油漬、磨損的標線。沒有用到任何照片。來源與授權不變。同一天再產生一次：地面圖不再含停機位與道路的標線，改由程式畫（`src/painted-lines-logic.mjs`）。 |

## 2026-12-23 天空，待人工複核

沒有加入新的資料來源或程式套件。

| 檔案 | 內容 |
| --- | --- |
| public/assets/sky/* | 四片雲、前方的小雲與兩層高雲的灰階圖、顏色表、清單 sky.json 與 NOTICE.txt，由 scripts/sky/build.sh 產生。sky.json 與 NOTICE.txt 的雜湊在 scripts/verify-assets.sh；其他檔案的 SHA-256 在 sky.json，同一支腳本逐一核對。 |
| public/audio/atc/atis-few、-scattered、-broken（新增）、-cloudy、-rain（重錄） | 用既有的 scripts/build-atc.mjs 與同一個語音模型錄製，讓通播的雲量與雲底和畫面一致。 |
| public/assets/rcss/clouds-fair.ktx2、clouds-broken.ktx2 | 移除，由上列檔案取代。 |

2026-12-24 雲重新產生一次（較薄、較軟、每種天氣至少兩種雲），陰天與下雨的通播再錄一次；來源、工具與授權不變。

製作時看過幾張天空照片，只用來比較雲的大小、疏密與明暗；照片沒有放進儲存庫，也沒有任何一部分成為素材。

## 2026-12-24 機外模型外觀改正與可打開的蓋子，待人工複核

來源檔沒有改動，也沒有加入新的來源、套件或授權。尺寸的出處在 `docs/REFERENCES.zh-TW.md`，只引用數字。照片只用來比較外觀，沒有放進儲存庫，也沒有任何一部分成為素材。

| 檔案 | 改變的內容 |
| --- | --- |
| aircraft.glb／.json | 由同一份 FlightGear 原始檔重建：右翼尖燈罩改回綠色；補上艙門、逃生門與蓋板的外框和接縫；引擎內壁、尾錐與噴口重新上色；加上使用痕跡。風扇罩、滑油小門、雷達罩、APU 艙門與地勤蓋從蒙皮切開，RAT、排氣活門與攻角葉片接上轉軸；罩內、輪艙與蓋內的設備為本專案自製。仍是 GPL-2.0，用同一種壓縮格式。 |
| public/assets/aircraft/NOTICE.txt | 修改聲明補上以上各項。 |

重建方法：`node scripts/rebuild-models.mjs outside hashes`，工具與版本不變。`scripts/aircraft/` 新增的 shapes.mjs、cowls.mjs、accessories.mjs、hatches.mjs、wells.mjs、mend.mjs、seals.mjs、seams.mjs、wear.mjs 為本專案自行撰寫，GPL-2.0-only。

## 2026-12-24 機外模型第二次外觀改正，待人工複核

來源檔沒有改動，也沒有加入新的來源、套件或授權。照片只用來比較外觀，沒有放進儲存庫，也沒有任何一部分成為素材。

| 檔案 | 改變的內容 |
| --- | --- |
| aircraft.glb／.json | 由同一份 FlightGear 原始檔重建：機鼻、機腹整流罩、尾錐與翼尖的平面彎成曲面；機腹整流罩加上封膠線；輪胎、輪框、起落架內筒、派龍、皮托管、放電刷與防撞燈罩重新上色；圓形的滑行燈、起飛燈、轉彎燈與落地燈為本專案自製，取代上游的多角形燈；翼尖加回上游的透明燈罩；拿掉機身頂上的第二個圓罩。仍是 GPL-2.0，用同一種壓縮格式。 |
| equipment.glb | 新檔案。蓋子裡的設備從 aircraft.glb 移出來，內容仍是本專案自製的形狀與上游的 RAT，GPL-2.0。它沒有自己的圖片。 |
| public/assets/aircraft/NOTICE.txt | 修改聲明補上以上各項。 |

重建方法：`node scripts/rebuild-models.mjs outside hashes`，工具與版本不變。`scripts/aircraft/` 新增的 smooth.mjs、pieces.mjs、lamps.mjs、tyres.mjs、rolling.mjs、fittings.mjs、fairing.mjs、finish.mjs、nodes.mjs、openings.mjs 為本專案自行撰寫，GPL-2.0-only。

## 2026-12-25 停放飛機的更正，待人工複核

這份文件與 `public/assets/rcss/NOTICE.txt` 寫著停放飛機的航空公司名稱與標誌已移除，實際上有兩處漏掉，從第一版場景就在公開網站上：小翼內側的「SAS」字樣，以及引擎外罩上的「LEAP」標牌。原因是建置時只改了藍色與垂直尾翼上的字，小翼上白色的字沒有處理；引擎的底圖整張照用。

| 檔案 | 改變的內容 |
| --- | --- |
| public/assets/rcss/aircraft-color.ktx2 | 由同一份 FlightGear 原始檔重建，兩個小翼的字與四個引擎標牌改成四周的顏色。仍是 GPL-2.0。同一次重做的另外三張圖與原檔完全相同 |
| scripts/aircraft/marks.mjs | 本專案自行撰寫，GPL-2.0-only：標誌在底圖上的位置與塗掉的方法 |

重建方法：`node scripts/build-terrain.mjs --tools … --cache … --only atlas`，工具為 sharp 0.35.6、ktx2-encoder 0.6.0、meshoptimizer 1.3.0。遠處市區圖（`city-*`、`pano-*`）裡的飛機用的是同一張底圖，圖上找不到紅色標牌，字小到認不出來，這次沒有重做，下次重建時會一起更新。`tests/aircraft-marks.test.mjs` 用上游的圖檢查塗掉前後。

## 2026-12-25 登機梯的踏階，待人工複核

原本的模型在樓梯口橫著一塊黑黃保險桿和兩根大樑，旅客穿過它們走上去；最低一階離地 28 公分，人的腳也沒有踩在踏面上。

| 檔案 | 改變的內容 |
| --- | --- |
| public/assets/ground/ground.glb、ground.json | 登機梯：兩段樓梯接成 19 階、每階同高，最低一階離地 18 公分；車架縮到樓梯下面，保險桿與尾燈分到兩側。仍是本專案自製，GPL-2.0-only |
| public/assets/ground/ground.glb、ground.json | 新增車輪輪擋、加油用梯子、餐車、行李車的簾子，以及走路、上樓梯與作業的姿勢；檔案多 8 KB。全部由本專案的程式做出來，沒有引入別人的素材，GPL-2.0-only |

重建方法：`node scripts/build-ground.mjs`，工具為 meshoptimizer 1.3.0、sharp 0.35.6、KTX-Software 4.4.0。

## 2026-12-28 機外模型的蒙皮，待人工複核

來源檔沒有改動，也沒有加入新的來源、套件或授權。照片只用來比較外觀，沒有放進儲存庫，也沒有任何一部分成為素材；照片的作者與授權在 `docs/REFERENCES.zh-TW.md`。

| 檔案 | 改變的內容 |
| --- | --- |
| aircraft.glb／.json | 由同一份 FlightGear 原始檔重建：進氣口內壁整圈都是內襯（原本每隔一個三角形是漆面），排水口、鉸鏈與油箱蓋後面加上淡淡的使用痕跡，每個頂點多記一個編號，說明那塊蒙皮有沒有鉚釘。仍是 GPL-2.0，用同一種壓縮格式。 |
| equipment.glb | 用同樣的步驟重做，內容逐位元相同。 |
| src/lamp-sight-data.mjs | 燈光被機身擋住的表，由新的模型重算。 |
| src/outside-rivets-logic.mjs | 本專案自行撰寫，GPL-2.0-only：鉚釘與細條紋由著色器算出，不是圖片。 |

修改聲明 `public/assets/aircraft/NOTICE.txt` 不變，它寫的「使用痕跡」與「進氣口」已包含以上各項。重建方法：`node scripts/rebuild-models.mjs outside hashes`，工具與版本不變。

## three.js 核心裡註明的出處

2026-12-27 依 three.core.js 0.186.1 自己的註解逐項查原處。「用到」是指本站的程式或 three.js 的繪圖程式與附加模組會不會執行到。

| 函式 | 註明的出處 | 原處的授權 | 比對與用途 |
| --- | --- | --- | --- |
| `generateUUID()` | Stack Overflow 回答 21963136，Jeff Ward | 網站標 CC BY-SA 4.0（與 GPL-2.0-only 不相容）；作者另在 http://jcward.com/UUID.js 以 MIT 授權提供同一段程式 | 與回答的 `e7()` 逐行相同，只改變數名稱與最後一行。依作者的 MIT。用到 |
| `CatmullRomCurve3` 裡的 `CubicPoly` | Stack Overflow 回答 23980479，cfh；ideone.com/NoEbVM | CC BY-SA 3.0，**與 GPL-2.0-only 不相容**；沒有找到作者的其他授權，three.js 是否另外取得同意也沒有查到 | C++ 改寫成 JavaScript，公式、函式名稱與註解都相同。沒有用到，**2026-12-27 已從本站的檔案去掉** |
| `Matrix4.invert()` | gl-matrix | MIT | 算法相同，寫法不同。用到 |
| `Ray.distanceSqToSegment()` | Geometric Tools，David Eberly | Boost 1.0，與 GPL 相容 | 結構與註解相同。只有點選線段時用到，本站沒有 |
| `ShapePath.toShapes()` | paper.js | 專案為 MIT；註明的那個檔案網址已不存在，沒有逐行比對 | 沒有用到 |
| `CameraHelper` | lightgl.js 的陰影範例 | MIT | 只有想法相同，程式不同。沒有用到 |
| `Triangle.closestPointToPoint()`、`Line3.distanceSqToLine3()` | 《Real-Time Collision Detection》5.1.5、5.1.9 | **無法確認**：註解說「依所附授權」，但書與附件不在公開網頁上 | 沒有比對。沒有用到 |
| `DataUtils` 的半精度浮點數表 | Jeroen van der Zijp 的論文，2010 年版 | **無法確認**：論文沒有寫授權 | 與論文的 `generatetables()` 結構相同。用到（`environment.mjs`、`sky.mjs`） |
| `BufferGeometry.computeTangents()` | terathon.com/code/tangent.html | **無法確認**：網頁拒絕讀取 | 沒有比對。沒有用到 |

另外幾處只引用公式或文獻（gamedev.net 的反插值、Paul Bourke 的立體視覺、球諧函數論文），不是程式。

**判斷**：核心依 three.js 作者給的 MIT 授權由本站提供，並把上表寫進 NOTICE.txt；繪圖程式先不散布。兩者不同的理由：

- 繪圖程式有好幾段來自兩個明確採 Apache-2.0 的專案，自由軟體基金會認為該授權與 GPL-2.0-only 不相容，和已經決定不散布的貼圖解碼器是同一種情形。
- 核心註明的出處，查得到授權的多半相容（MIT、Boost、ISC）；查不到的不能當作不相容，也不能當作沒有問題。
- 例外是 `CubicPoly`：它的出處確定不相容，和繪圖程式是同一種問題，只是一小段而且本站沒有用到。所以本站的檔案裡沒有它。

**去掉了什麼**（2026-12-27）：`build-three.mjs` 製作核心時去掉 `CubicPoly`、它的五個暫存變數與整個 `CatmullRomCurve3`，所以本站的 `three.core.min.js` 是 three.js 的修改版，檔案開頭、three.json 與 NOTICE.txt 都有註明。

- 留下一個自己寫的同名空類別，因為 `three.module.js` 會把核心的每個名稱再轉出去，少了名稱整個程式就無法啟動。用到它會直接報錯，說明已經去掉。
- 本站的程式、載入器、鏡頭控制都沒有用到這個名稱；`three.module.js` 只轉出，不使用。`tests/library-hosts.test.mjs` 會核對本站的檔案。
- 腳本核對那一段的雜湊。換 three.js 版本時，那一段找不到或有任何不同，製作就停下來，要重新看過。

這是工程上的判斷，不是法律意見。

## 風險與限制

- 2026-11-18 資產匯入 Actions 成功。五項資產與最佳化模型的校驗已納入 CI 及正式部署；本地資產缺失禁止發布，不再回退到外部模型。原始來源包的重建驗證由既有驗收報告提供，並非本次重新執行。
- 現成模型的個別材質、原始作者來源與版權聲明應在匯入後再次人工審查。
- 尚未驗證真實手機效能。
- GPLv2 下模型與原始資料的相同位置可取得性非常重要；不能只提供未經核對的上游主分支連結。
- Basis Universal 解碼器採 Apache-2.0，自由軟體基金會認為該授權與 GPL-2.0-only 不相容。本專案未將它併入或散布，它在獨立的 Web Worker 中執行，只以訊息交換貼圖資料。這是工程上的隔離做法，是否足夠屬法律判斷；若要完全排除疑慮，專案著作權人可為自撰程式加上例外條款，或改用不需解碼器的貼圖格式。
- three.js 的 `build/three.module.js`（2026-12-27 審查 0.186.1）：整個檔案標示 MIT，但註解自己寫明幾段著色器的出處是 Apache-2.0 的專案。穿透材質的 `getVolumeTransmissionRay()`、`applyIorToRoughness()` 等與 Khronos glTF-Sample-Viewer 幾乎逐行相同，連註解也一樣；`D_Charlie()`、`V_Neubelt()` 與 AgX 色調映射來自 Google Filament。檔案裡沒有 Apache-2.0 的聲明，也沒有寫原作者是否另外同意以 MIT 授權。依上面 Basis Universal 的同一標準，本站先不散布這個檔案。要改由本站提供，需維護者決定：接受 three.js 專案的 MIT 標示、為自撰程式加上例外條款，或製作時去掉那幾段。核心 `three.core.js` 的情形另列在「three.js 核心裡註明的出處」；`KTX2Loader.js` 有一張格式編號表註明取自 Basis Universal，只是介面的編號，不含它的程式。
- 無線電引句：美國聯邦職員的職務發言在美國不受著作權保護（17 USC 105），但沒有逐一查證每位管制員的身分；機組的發言不適用這一條。引用的是簡短、功能性的句子並附來源；是否完全符合台灣著作權法第 52 條的合理引用目的，沒有定論。有人要求移除時，刪掉該段資料與音檔即可。
- 這份工程審查不是律師正式法律意見。

## 授權參考

- https://www.gnu.org/licenses/old-licenses/gpl-2.0.html
- https://www.gnu.org/licenses/gpl-faq.html
