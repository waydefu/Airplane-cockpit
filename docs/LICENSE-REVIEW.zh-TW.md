# A320 開源資產授權審查

審查日期：2026-11-18；2026-12-22 更新（最佳化模型、機外模型、地勤素材、音效、場景、語音、字型）

## 法律與技術判定

| 資產 | 授權與處理 |
| --- | --- |
| FlightGear A320-family 原始模型 | GPL-2.0；允許依授權條款修改、再散布。 |
| radebit 衍生的 cockpit.glb、manifest | THIRD_PARTY_NOTICES 明確標示 FlightGear A320-family 衍生 GPL-2.0 資產；可在保留來源、著作權、完整對應原始資料等義務下匯入。 |
| radebit 網站原始碼 | **不採用**；GitHub 儲存庫沒有明確的整體程式碼授權。 |
| FlyByWire A32NX | **不採用程式或資產**；GPL-3.0 與其他權利問題需另外處理。 |
| OpenA3XX Flightdeck | **不採用程式或資產**；GPL-3.0。 |
| Three.js | MIT 授權，固定版本 CDN 載入。 |
| 本專案自行撰寫的網站程式 | GPL-2.0-only。 |
| cockpit.opt.glb／.json | 由上列 GPL-2.0 模型以 scripts/optimize-assets.mjs 產生，仍為 GPL-2.0；上游貼圖在燃油面板左右兩組泵都印成 R TK PUMPS，此處以同一張貼圖的 L 更正左側；修改聲明見 public/assets/a320/NOTICE.txt。 |
| cockpit.surface.bin.gz／.json、surface-detail.bin.gz／.json | 由本專案腳本從上列 GPL-2.0 模型以光線追蹤計算產生，未使用照片或第三方貼圖，授權為 GPL-2.0-only；細節紋理於瀏覽器內以程式產生。 |
| public/assets/aircraft/ | 由對應來源包內的 FlightGear A320-family 機身與 LEAP-1A 模型，以 scripts/build-aircraft.mjs 產生，GPL-2.0。上游的註冊編號、廠商標誌與航空公司圖樣已移除，改用本專案自訂、不代表任何航空公司的塗裝。 |
| public/assets/ground/ | 車輛、人員與貼圖由本專案腳本產生，GPL-2.0-only；腳本即為完整對應來源。字樣以文泉驛正黑與 Liberation Sans 轉成圖形，未散布字型檔。 |
| public/audio/a320/ | FlightGear A320-family 音效剪輯與轉檔，GPL-2.0；逐檔來源見該目錄 sources.json。上游整包以 GPL-2.0 發布，沒有另外註明原始錄音者，因此本專案也只能追溯到上游。引擎錄音是 CFM56，不是 LEAP-1A。風聲、機坪、雨聲、電動液壓泵與電源車由瀏覽器合成。 |
| public/audio/atc/ | 自撰腳本，以 Piper 離線合成。使用的語音模型訓練資料為公有領域或 CC0，模型與合成程式均未散布；見該目錄 NOTICE.txt。 |
| public/audio/chatter/ 語音 | 以 Piper 離線合成，模型與合成程式均未散布，沒有使用任何錄音。語音資料為公有領域或 CC0，見該目錄 NOTICE.txt。 |
| public/audio/chatter/ 無線電台詞 | **不屬於本專案的 GPL 範圍**：新聞報導引述的真實通話短句，逐段列出出處，本專案不主張權利。中文翻譯、說明與機組廣播為自撰，GPL-2.0-only。 |
| public/assets/rcss/ 山形（pano-*，真實地面失敗時才用） | SRTM、GMTED2010、ETOPO1，公有領域，經 Terrain Tiles on AWS 取得。 |
| public/assets/rcss/ 停放飛機 | FlightGear A320-family，GPL-2.0；航空公司名稱與標誌已移除。 |
| public/assets/rcss/ 其餘 | 本專案自行產生，GPL-2.0-only。未使用 OpenStreetMap、商用地圖或照片，也沒有收錄任何衛星影像；機場配置只取用公開圖面的位置數值，未複製圖面。 |
| public/assets/rcss/ 與 scripts/surroundings.mjs 的機場周圍（國道、街道、橋梁、地下道、河岸、公園、房屋一般高度、顏色） | 由下表資料讀出位置與數值，簡化後重新繪製。政府資料採政府資料開放授權條款－第1版：每一項都要照附件「顯名聲明」的格式署名，未署名視為自始未取得授權；署名全文寫在該目錄 NOTICE.txt、網頁「授權與來源」與 docs/REFERENCES.zh-TW.md，都不能刪。第四條第二項：與 CC BY 4.0 相容。其餘兩項為 CC BY 4.0。條款與各資料頁於 2026-12-23 重新打開核對。沒有使用任何軍事設施的資料。這不是法律意見。 |
| public/scenery/taiwan/ 高程，臺北市、新北市、基隆市 | 內政部 2026 年版 20 公尺 DTM（https://data.gov.tw/dataset/178729 ），採政府資料開放授權條款－第1版。條款第三條第二項：衍生物也要照附件「顯名聲明」的格式署名，未署名視為自始未取得授權；署名寫在該目錄 NOTICE.txt、index.json 與網頁的「授權與來源」，三處都不能刪。第四條第二項：與 CC BY 4.0 相容，依 CC BY 4.0 利用即符合本條款；與 GPL-2.0 並存的依據因此和下一列的 CC BY 4.0 相同。條款於 2026-12-23 重新打開核對。原始檔由專案所有人從政府網站下載，沒有放進儲存庫。這不是法律意見。 |
| public/scenery/taiwan/ 高程，其他地區 | SRTM（空白處含 GMTED2010、ETOPO1），公有領域，經 Terrain Tiles on AWS 取得。實際使用的來源以該目錄 NOTICE.txt 與 index.json 為準。 |
| public/scenery/taiwan/ 顏色、土地類別、海陸與河道 | ESA WorldCover 2020、2021 的 Sentinel-2 年度合成圖與 2021 v200 土地類別，CC BY 4.0，須署名並註明修改。自由軟體基金會列 CC BY 4.0 與 GPL 相容（2026-12-22 首次查閱；同日第二次與 12-23 都無法開啟，公開前再確認一次）。 |
| 不採用的地面資料 | Copernicus GLO-30（義務往下傳，與 GPL-2.0 的關係不明）、社群轉製的 terrain-rgb 圖磚、EOX 2018 年以後的合成圖（CC BY-NC-SA）、OpenStreetMap 系列（ODbL）、Google 資料。`tests/land-data.test.mjs` 會檢查。 |
| public/fonts/ B612 | SIL OFL 1.1，授權全文見 public/fonts/OFL.txt。 |
| Basis Universal 貼圖解碼器 | Apache-2.0，執行時由固定版本 CDN 載入，本專案不散布；見下方風險。 |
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
- 上游第三方聲明：https://github.com/radebit/flight-simulator/blob/b2afd173081aea5db00031baa1003aa7c46a789a/THIRD_PARTY_NOTICES.md

## 已匯入模型檔案及 Git blob SHA 校驗值

| 檔案 | 預期 Git blob SHA-1 |
| --- | --- |
| cockpit.glb | b9f584c21f00fba72e31aeb08a2a521fd44c14a7 |
| cockpit-manifest.json | e6aad61c33116bb8e8bbfac11e7b03fff5c4c2d3 |
| flightgear-source.tar.gz | d327b3b21c7d6ccbe7f50bf3fcf292f1d897260a |
| LICENSE.txt | 23cb790338e191e29205d6f4123882c0583ef8eb |
| NOTICE.txt | 7c9de627abb6757981c239f39f36dc02eed4b915（本專案增補修改聲明後的現行版本） |

GitHub Actions 下載後先以 git hash-object 逐項比對，再提交到功能分支。模型需和授權全文、原始 AC3D 與貼圖、修改聲明及轉換腳本一起提供，符合 GPLv2 對對應來源的義務。網站提供同站來源下載連結。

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
