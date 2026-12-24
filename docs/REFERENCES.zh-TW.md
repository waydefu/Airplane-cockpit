# 參考資料與已查證事實

查閱日期：**2026-12-22**（下列所有來源相同）。本文件供開發者核對座艙行為，**不是飛行手冊、檢查表或訓練教材**。

## 使用規則

- 只取事實，並以自己的文字重寫。不複製來源的句子、表格、圖、截圖或照片，也不把手冊放進本儲存庫。
- 不使用第三方網站流出的 FCOM、FCTM、AMM 或航空公司文件；搜尋到也略過。
- 可信度標記：
  - **【確認】** 兩個以上互相獨立的來源一致。
  - **【單一】** 只有一個來源。
  - **【衝突】** 來源互相矛盾，列出各方說法，不自行裁決。
  - **【未驗證】** 沒有找到可用來源。
- 重要限制：F1（FlightGear）與 F2／F3（FlyByWire）是兩個各自開發的**模擬器**，不是 Airbus 原始資料。兩者一致時標為【確認】，意思是「兩個獨立專案的理解相同」，不等於經 Airbus 證實。有 Airbus、EASA 或民航局來源者會另外註明。
- 數值會因機身改裝、選配與軟體版本而不同。

## 來源清單

| 代號 | 標題 | 發行者 | 授權／著作權狀態 | 本專案可如何使用 |
| --- | --- | --- | --- | --- |
| F1 | [A320-family](https://github.com/legoboyvdlp/A320-family)，修訂 `fec1ecba767c8fffd145337b27012e89c01e3ade` | FlightGear A320-family 開發者 | GPL-2.0 | **GPL 素材**：可依授權使用，須保留來源、授權與署名；自行標示 GPL v3 的兩個錄音與來源不明的檢查卡圖片不使用，見[授權審查](LICENSE-REVIEW.zh-TW.md) |
| F2 | [A32NX 文件](https://docs.flybywiresim.com/pilots-corner/a32nx/a32nx-briefing/)（頁面日期 2026-11-17；原始庫 `flybywiresim/docs` 修訂 `c479dbd`） | FlyByWire Simulations | 原始庫沒有找到 LICENSE 檔，視為保留所有權利 | **事實參考與連結**；不複製文字或圖片 |
| F3 | [aircraft 原始碼](https://github.com/flybywiresim/aircraft)，修訂 `c395c8c05236fefa933aa9cea46af1f8a47edc02` | FlyByWire Simulations | 程式碼 GPL-3.0；3D 資產 CC BY-NC 4.0 | **只作事實參考**；兩種授權都不能併入本專案（GPL-2.0-only） |
| A1 | [Safe Aircraft Parking](https://safetyfirst.airbus.com/safe-aircraft-parking/)，Safety first #29，2020-01 | Airbus | © Airbus，保留所有權利 | 事實參考與連結 |
| A2 | [Cockpit Control Confusion](https://safetyfirst.airbus.com/cockpit-control-confusion/)，Safety first，2023-10 | Airbus | © Airbus，保留所有權利 | 事實參考與連結 |
| A3 | [Inadvertent Actions on Cockpit Overhead Panel](https://d10x.airbus.com/safety-experience-inadvertent-actions-on-cockpit-overhead-panel/)，Destination 10X | Airbus | © 2026 Airbus SAS，保留所有權利 | 事實參考與連結 |
| E1 | [型別檢定資料表 EASA.A.064](https://www.easa.europa.eu/en/downloads/16507/en)，第 63 版，2026-11-24 | EASA | © EASA，保留所有權利 | 事實參考與連結 |
| A4 | [A320 Aircraft Characteristics](https://mediaassets.airbus.com/pm_38_916_916266-iujedqawwy.pdf?fileName=aca32001-jul-2026-2.pdf)，2026-07 修訂 | Airbus | © Airbus，保留所有權利 | 事實參考；不複製圖文 |
| L1 | LEAP-1A 型別資料表 TADS No. 778，第 2 版 | 日本國土交通省航空局 | 未另行確認 | 事實參考；不複製圖文 |
| E2 | [NPA 2009-12 意見回覆文件](https://easa.europa.eu/fi/downloads/966/en)，2011-02-07（內含 Airbus 提出的意見） | EASA | © EASA，保留所有權利 | 事實參考與連結 |
| E3 | [型別檢定資料表 EASA.E.110](https://www.easa.europa.eu/en/downloads/20086/en)（LEAP-1A、-1C），第 14 版，2026-05-11 | EASA | © EASA，保留所有權利 | 事實參考與連結 |
| U1 | [14 CFR 25.1322 Flightcrew alerting](https://www.ecfr.gov/current/title-14/section-25.1322) | 美國聯邦法規（eCFR） | 美國政府法規，公共領域 | 事實參考 |
| T1 | [eAIP RCSS AD 2 臺北／松山](https://ais.caa.gov.tw/eaip/)，AIRAC AIP AMDT 05/26，2026-10-29 生效 | 中華民國交通部民用航空局 | 頁面未見開放授權聲明，視為保留所有權利 | 事實參考與連結；**不得複製航圖**，且不可用於實際飛航 |
| T2 | [臺北國際航空站](https://www.tsa.gov.tw/)公布的場面配置圖，2016-10 | 交通部民用航空局臺北國際航空站 | 未見開放授權聲明，視為保留所有權利 | 事實參考；**不得複製圖面** |
| N1 | WMM2025 世界磁場模型，經 [pygeomag](https://pypi.org/project/pygeomag/) 計算 | NOAA NCEI／英國地質調查局 | 模型屬公共領域 | 計算結果可用 |
| G1 | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)（此處為 SRTM，空白處 GMTED2010、ETOPO1） | USGS／NASA／NOAA，Mapzen／Tilezen 整理 | 公有領域，要求標明來源 | 臺北市、新北市、基隆市以外的地面高度；可轉製散布 |
| G2 | [ESA WorldCover](https://esa-worldcover.org/en/data-access) 2020 v100、2021 v200：土地類別與 Sentinel-2 年度合成圖 | ESA WorldCover consortium | CC BY 4.0 | 地面顏色、類別、海陸與河道；可轉製散布，須署名 |
| G3 | [內政部 2026 年版 20 公尺 DTM](https://data.gov.tw/dataset/178729) | 內政部（國土測繪中心等測製，空載光達，多數為 2021–2022 年） | 政府資料開放授權條款－第1版 | 臺北市、新北市、基隆市的地面高度（421 幅）；可轉製散布，須照條款附件的格式署名 |
| W1 | [Taipei Songshan Airport](https://en.wikipedia.org/wiki/Taipei_Songshan_Airport) | 維基百科 | CC BY-SA 4.0 | 次要事實參考；不複製文字 |
| I1 | [ICAO 引擎排放資料庫](https://www.easa.europa.eu/en/domains/environment/icao-aircraft-engine-emissions-databank)，LEAP-1A26，編號 20CM089；數值取自 OpenAP 的整理 | EASA 代 ICAO 發布 | 未另行確認 | 事實參考 |
| O1 | [OpenAP](https://github.com/junzis/openap) 與其 WRAP 統計（A320、A320neo 的 ADS-B 實際飛行範圍、阻力係數） | 荷蘭台夫特理工大學 | LGPL-3.0 | **只作事實參考**；不複製程式 |
| B1 | Bartel、Young，Simplified Thrust and Fuel Consumption Models for Modern Two-Shaft Turbofan Engines，J. Aircraft 45（2008） | AIAA | 保留所有權利 | 公式作事實參考；經 O1 的整理取得，未讀原文 |
| U2 | [14 CFR 25.109 Accelerate-stop distance](https://www.law.cornell.edu/cfr/text/14/25.109) | 美國聯邦法規 | 公共領域 | 事實參考 |
| U3 | AC 00-65 Change 1，Towbar and Towbarless Movement of Aircraft，2010-11-08 | 美國 FAA | 公共領域 | 事實參考 |
| T2 | [松山機場停機坪安全管理規定](https://www.tsa.gov.tw/tsa/images/epost/files/9%E6%9D%BE%E5%B1%B1%E6%A9%9F%E5%A0%B4%E5%81%9C%E6%A9%9F%E5%9D%AA%E5%AE%89%E5%85%A8%E7%AE%A1%E7%90%86%E8%A6%8F%E5%AE%9A-1091112(2).pdf)，2020-11 版；可能已有新版 | 臺北國際航空站 | 未另行確認 | 事實參考與連結 |
| T3 | [Ground Operations Safety Manual](https://www.changiairport.com/content/dam/changiairport/sg/corporate/evergreen/resources/forms-and-manuals/documents/gosm-issue2-ver-1.pdf)，第 2 版 | 樟宜機場集團 | 保留所有權利 | 事實參考與連結 |
| M1 | [AO-2016-046](https://atsb.gov.au/node/8011) A320 機尾觸地調查 | 澳洲 ATSB | 未另行確認 | 事實參考與連結；數值取自網頁搜尋摘要 |

查過但**沒有取得可用內容**：SKYbrary 的 dark cockpit 頁面（只回傳驗證頁）、Airbus 的 IRS Alignment 影片頁（只有簡介，沒有數據）、Airbus A330neo 座艙 PDF（檔案無法讀取）。

## 1. 頂板按鍵、旋鈕與燈號

### 顏色原則

- 美國法規規定：警告用紅色，注意用琥珀色或黃色，提示不得用紅色或綠色。【單一】U1
- Airbus 表示其座艙以琥珀色代表異常；黃色大量用於非警示資料，例如 PFD 的飛機符號、滾轉指標與數值框。【單一，Airbus 意見】E2
- 「暗艙」概念：系統都在正常位置時，頂板按鍵不亮；亮起代表偏離正常設定、有故障或暫時狀態。F2 的電力面板頁描述了「全部 AUTO 即無燈亮」。【單一】F2。沒有取得 Airbus 對此名詞的正式定義。【未驗證】

### 各控制器

| 控制器 | 狀態與燈號 | 可信度 |
| --- | --- | --- |
| BAT 1／2 | 正常（AUTO）不亮；白色 OFF 需電池匯流排有電才會亮；琥珀色 FAULT | 【確認】F1、F2 |
| 電池電壓窗 | 直接顯示熱匯流排電壓，電池開關在 OFF 時仍可見；正常 25–31 V | 【確認】F1、F2（OFF 時可見僅 F1） |
| EXT PWR | 綠色 AVAIL：外電已接上且參數正常；按下後改亮 ON。引擎發電機供電時 ON 仍亮 | 【確認】F1、F2 |
| EXT PWR 的 ON 顏色 | F1 貼圖為**藍色**，F2 文件寫**白色** | 【衝突】 |
| APU MASTER SW | 藍色 ON；琥珀色 FAULT | 【確認】F1、F2 |
| APU START | 藍色 ON；可用後 ON 熄滅、綠色 AVAIL 亮 | 【確認】F1、F2 |
| APU GEN | 正常不亮；白色 OFF；琥珀色 FAULT | 【確認】F1、F2（白色僅 F1 貼圖） |
| APU BLEED | 藍色 ON；琥珀色 FAULT | 【單一】F1 |
| ADIRS 模式旋鈕 | OFF／NAV／ATT 三位置；ATT 只提供姿態、加速度與航向 | 【確認】A3、F1、F2 |
| ADIRS 旋鈕排列 | 由左到右為 1、3、2；模型的面板文字與部件位置相同。F2 的 ADIRS 面板圖與 [Aviation Hunt 的 26VU 面板圖](https://www.aviationhunt.com/a320-adirs-control-panel/)也是這個次序，圖只看不用 | 【確認】F1、F2 |
| ADIRS 的 ATT | 沒有位置、地速與航跡；航向要在 MCDU 輸入，約每 10 分鐘更新一次。空速與高度來自同一組的大氣資料部分，只要旋鈕不在 OFF 就有；垂直速度改用氣壓值 | 不提供導航資料【確認】F2、F3；輸入與更新間隔【單一】F2；大氣資料與垂直速度【單一】F3 |
| ADIRS 旋鈕機構 | **先拉起才能轉動**，用來防止誤觸 | 【單一，Airbus】A3 |
| IR、ADR 按鍵 | 白色 OFF、琥珀色 FAULT；開機自檢時會短暫閃亮 | 【確認】F1、F3（顏色僅 F1） |
| ADIRS ON BAT | 琥珀色；開始對準時短暫亮起自檢，由電池供電時持續亮。F3 設為約 10.5 秒後亮 5.5 秒 | 【確認】F1、F2（秒數僅 F3） |
| BEACON | 開關；控制機身上下兩盞紅色閃光燈 | 【單一】F2 |
| SEAT BELTS | 切換時客艙有低音鐘聲；駕駛艙門關閉時幾乎聽不見 | 【單一】F2 |
| DOME | OFF／DIM／BRT | 【確認】F1、F2 |
| ANN LT | TEST／BRT／DIM；TEST 點亮所有告示燈與 FCU 全部字段 | 【確認】F1、F2 |
| 整體照明與泛光 | 頂板一個亮度鈕；中央台另有主面板泛光、主面板與中央台整體照明；遮光罩有 FCU 背光與 FCU 顯示亮度 | 【確認】F1、F2 |

### 只有電池時，哪些顯示器會亮

- 在地面靜止且只有電池時，AC ESS 匯流排沒有電，因此 PFD、ND、E/WD、SD、MCDU 都是暗的。靜變流器要在空速超過約 50 kt（或緊急發電測試）時才會供應 AC ESS。【確認】F1、F2、F3
- 靜變流器本身在地面要**兩顆電池**都接上才會工作。【確認】F1、F3
- 各顯示器的電源：機長 PFD、ND 與 E/WD 由 AC ESS 供電，副駕駛 PFD、ND 由 AC 2 供電。【確認】F1、F3（F1 只核對 PFD 與 E/WD）
- 左側 MCDU 的匯流排：F1 為 AC 1，F3 為 AC ESS SHED。【衝突】
- 備用儀表（ISIS）由 DC ESS 供電，所以兩顆電池接通時會亮；F3 設定開機自檢為 90 秒。【單一】F3

## 2. 停機時的顯示內容

### 共通

- 主顯示器斷電一段時間後再通電會先自檢：F1 為 35–40 秒，F3 預設 15 秒。會自檢【確認】；時間【衝突】F1、F3

### PFD

- ADIRS 關閉：姿態、航向、垂直速度與高度的刻度由紅色旗標（ATT、HDG、V/S、ALT）取代；空速為 SPD 旗標。【確認】F1、F2。例外：F1 在三個 ADR 都關閉時改顯示備用速度刻度。【單一】F1
- 轉到 NAV 後，大氣資料先出現，姿態與航向約 20–30 秒後有效，但位置要等完整對準。【確認】F1、F3
- 靜止時空速刻度停在最低值 30 kt。【確認】F1、F2
- 選定目標為藍色（青色），代管目標為洋紅色；高度數字為綠色，負值加註 NEG；實際航跡為綠色菱形；選定航向為藍色三角形。【單一】F2
- 俯仰刻度每 10° 有大刻度，細刻度間隔 2.5°；滾轉刻度到 45°。【單一】F2
- 地平線顏色：F2 文件寫黑色，F3 程式畫白色。【衝突】

### ND

- 未對準時顯示紅色航向旗標與地圖不可用訊息；左上角有地速與真空速，低速時真空速為虛線。【單一】F1

### E/WD

- 引擎未運轉、FADEC 未通電時，參數以琥珀色 XX 表示。【單一】F1
- 停機常見備忘（綠色）：左側為 SEAT BELTS；右側為 PARK BRK、APU AVAIL 或 APU BLEED。【確認】F1、F3
- **APU AVAIL 與 APU BLEED 不會同時出現**：開啟引氣後由後者取代前者。【確認】F1、F3
- 對準中顯示 IRS IN ALIGN 與剩餘分鐘，引擎運轉時變成琥珀色。【確認】F1、F3
- 兩個專案的備忘清單都沒有「EXT PWR」這一項。【未驗證】

### SD

- 停機、無其他呼叫時的自動頁面是 **DOOR**。【確認】F1、F3
- **APU MASTER 接通就自動切到 APU 頁**，到 APU 可用後約 10 秒才離開。【確認】F1、F2、F3
- ELEC 頁在停機時需要手動選取。【確認】F1、F3
- 下方固定顯示外界溫度、時間與總重；引擎未啟動前總重為藍色虛線。【單一】F2

ELEC 頁：

- 匯流排名稱有電為綠色、無電為琥珀色。【確認】F1、F3
- 電池方框在開關關閉時顯示 OFF；電池與 DC BAT 之間的連線只在接觸器閉合且有充放電時出現。【確認】F1、F3
- 正常範圍：交流 110–120 V、390–410 Hz；電池 25–31 V。【單一】F1（電池範圍另有 F2）
- EXT PWR 標題正常時的顏色：F1 綠色，F3 白色。【衝突】

APU 頁：

- 顯示 N、EGT、發電機負載／電壓／頻率、引氣活門與壓力，以及 FLAP OPEN。沒有資料時為琥珀色 XX。【確認】F1、F3
- N 刻度 0–120 %；102 以上為琥珀色，107 以上為紅色。【確認】F1、F3
- 發電機按鍵關閉時，方框顯示 OFF，標題為琥珀色。【確認】F1、F3

### MCDU

- 通電後停在 MCDU MENU 頁，可選 FMGC、ATSU、AIDS、CFDS。【確認】F1、F3（項目見 F2）
- 停機準備階段在 INIT 頁進行 IRS 初始化。【單一】F2

### FCU

- 旋鈕三種動作：**推＝交給系統代管，拉＝使用選定值，轉＝改變數值**。【確認】F1、F2
- 代管時速度與航向窗顯示虛線加圓點；高度窗永遠顯示數字，不會變虛線。【單一】F2
- 只轉不拉是預選，逾時恢復虛線：速度約 10 秒，航向與垂直速度約 45 秒。【單一】F2
- 範圍：速度 100–399 kt、馬赫 0.10–0.99、**高度 100–49000 ft**。【確認】F1、F2（高度另有 F3）
- 高度外圈可選每格 100 或 1000 ft。【確認】F1、F2
- 垂直速度 ±6000 ft/min，飛行路徑角 ±9.9°。【單一】F2
- 初始值：F1 設為速度 100、航向 360、高度 10000。【單一】F1；實機冷啟動的初始值【未驗證】

## 3. 機械動作

F1 的角度與行程來自模型動畫，可作為繪製依據，但不是實機量測值。

| 控制器 | 動作與範圍 | 可信度 |
| --- | --- | --- |
| 頂板按鍵／遮光罩按鍵 | 行程約 0.75 mm／1.5 mm | 【單一】F1 |
| 撥桿開關 | 每段約 30° | 【單一】F1 |
| ADIRS 旋鈕 | OFF −35°、NAV 0°、ATT +35°。F2 的面板圖上，OFF 與 ATT 離 NAV 較遠，目測約 50–60°；面板與 3D 都用模型的角度 | 【單一】F1 |
| 照明旋鈕 | 約 −125° 至 +125° | 【單一】F1 |
| FCU 旋鈕 | 每格約 11.25°；推、拉有短行程；高度外圈轉約 65° | 【單一】F1 |
| 引擎主控桿 | 先提起再扳動，約 55° | 【單一】F1 |
| 引擎模式旋鈕 | 三位置，左右約 53°；順時針轉到 IGN/START | 角度【單一】F1；方向【單一，Airbus】A2 |
| 停留煞車手柄 | **先拉起、順時針轉到 ON、再放開**；解除為逆時針 | 【確認】A2、F2；轉角約 90°【單一】F1 |
| 停留煞車壓力 | 引擎停止後靠蓄壓器維持，設計約 12 小時；三針表顯示蓄壓器與左右煞車壓力 | 【單一，Airbus】A1 |
| 推力手柄 | 段位依序為 IDLE、CL、FLX/MCT、TOGA，對應 0／25／35／45°；自動推力**不會**帶動手柄 | 【確認】F1、F3（不帶動僅 F2） |
| 反推力 | 需先提起卡榫。慢車反推約 −6°、全反推約 −20° | 角度【單一】F3；卡榫【單一】F1 |
| 襟翼手柄 | 0、1、2、3、FULL 五段，提起才能離開卡槽；模型每段約 14° | 段位【確認】F1、F2；角度【單一】F1 |
| 減速板手柄 | 壓下才能移動，拉起為預位；有半開卡槽 | 【確認】F1、F2 |
| 起落架手柄 | 需先拉出再上下扳動；模型行程約 50° | 【單一】F1 |
| 側桿 | 放手回中，不傳回舵面力量；模型每軸總行程約 14° | 回中【確認】F1、F2；角度【單一】F1 |
| 俯仰配平輪 | 與水平安定面機械連動，自動配平時會跟著轉；手動優先 | 【單一】F2 |
| 方向舵踏板 | 模型前後約 ±50 mm，踏板前緣另壓約 15° 為煞車 | 【單一】F1 |

A1 的停留煞車說明是跨機型文章；A320 系列以黃色液壓系統的蓄壓器供應。

## 4. APU、電力與 ADIRS

### APU 啟動

1. MASTER 接通：APU 控制系統自檢，進氣門與燃油活門開啟。【確認】F1、F2
2. 進氣門全開後起動機才運轉。F1 的開門時間為 12 秒，F3 為 6–12 秒。順序【確認】；時間【衝突】
3. 起動機運轉約 1.5 秒後點火；N 約 55 % 時起動機脫開。【確認】F2、F3（同一團隊，獨立性較低）
4. N 達 95 % 後 2 秒，或超過 99.5 %，AVAIL 亮起。【單一】F2
5. 從點火到 100 % 約 45 秒。【單一】F3。EGT 峰值約 720 °C（F3）或 800 °C（F1），穩定後約 400–415 °C。形狀【確認】，峰值【衝突】

### APU 停止

- 用過引氣後，MASTER 關閉仍會冷卻運轉一段時間：F2 文件寫 60 秒，F1 與 F3 程式都用 120 秒。【衝突】
- N 降到約 7 % 時進氣門關閉。【確認】F1、F2（F1 以同一數值作為允許再啟動的門檻）
- 從 100 % 降到停止約 50 秒。【單一】F3
- 只靠電池時，電池電壓過低或關閉電池會使 APU 自動停車。【確認】F1、F2

### 電力

- 優先順序：引擎發電機 ＞ 外部電源（ON 時）＞ APU 發電機。外電或 APU 任一者可供應整個網路。【確認】F1、F2
- 電池在三種情況接上 DC BAT：APU 啟動中、電壓低於約 26.5 V 需充電、低速且交流全失。【確認】F2、F3
- APU 型號有三種核准選項：Garrett 36-300、APS 3200、Honeywell 131-9[A]。【單一，EASA】E1
- A320-251N 使用 CFM LEAP-1A26，A320-271N 使用 PW1127G-JM。【單一，EASA】E1

### ADIRS 對準

- 時間隨緯度增加。以松山緯度 25.07° 計算，F1 的公式得約 **6.3 分鐘**，F3 的公式得約 **5.5 分鐘**。約 5.5–6.5 分鐘【確認】F1、F3；沒有取得 Airbus 公布的數字【未驗證】
- 緯度超過 82° 不能對準。【單一】F3
- 對準期間飛機不可移動，移動會重新開始。【單一】F3
- 完成對準後，短暫離開 NAV 再於 5 秒內轉回，會做較短的快速對準（F3 設為 3 分鐘以內）。【單一】F3
- 旋鈕轉到 OFF 會關掉整組 ADIRU，包括大氣資料。【單一，Airbus】A3
- 飛行中轉到 ATT 或 OFF 就失去導航資料，要落地重新對準才能恢復。【單一，Airbus】A3

## 5. 停機座艙的聲音

| 聲音 | 觸發 | 可信度 |
| --- | --- | --- |
| 繼電器／接觸器喀聲 | 電池、外電或 APU 發電機的接觸器動作；APU 起動機接觸器 | 接觸器有聲音【確認】F1、F3；前三項僅 F1，起動機僅 F3 |
| 航電與冷卻風扇持續聲 | 主交流匯流排有電（F1 要求 AC 1 與 AC 2，F3 看 AC 1） | 【確認】F1、F3 |
| 空調氣流聲 | 空調組件運轉（需要引氣），不是只開 APU BLEED 按鍵 | 【單一】F1 |
| APU 進氣門開啟、起動、加速、停止 | 隨進氣門位置與 N 變化，駕駛艙內可聽見 | 【確認】F1、F3（進氣門聲僅 F3） |
| 客艙鐘聲 | 安全帶或禁菸燈切換，且 DC ESS 有電 | 【確認】F1、F2、F3 |
| 按鍵、旋鈕、撥桿、推力段位聲 | 操作本身，與系統是否通電無關 | 【單一】F1 |
| 黃色電動液壓泵 | 手動開泵，例如補充煞車蓄壓器 | 聲音【單一】F1；用途【單一，Airbus】A1 |
| 雨聲、雷聲 | 天氣 | 【單一】F1 |

實際音量與各架差異：【未驗證】。引擎、襟翼馬達、鐘聲與電源車的音高，以及座艙內引擎底噪與國道的頻譜，依下一節的量測；其他頻譜沒有錄音依據。空調聲自 2026-12-23 起由本專案合成；頻譜與響度照網站原本的聲音量測設定，不代表真機。

### 機器的音高與音色

下列錄音**只用來量數字**，沒有放進網站，也沒有人聽過；引擎型號是由聲音推算，上傳者沒有寫。

| 事實 | 可信度 |
| --- | --- |
| LEAP-1A：N1 100% 為 3,856 rpm、N2 100% 為 16,645 rpm；液壓泵的齒輪比 | 【單一，官方】[EASA E.110](https://www.easa.europa.eu/en/downloads/20086/en) |
| 引擎液壓泵的音是 N2 轉軸音的 1.90 倍 | 自行計算：官方齒輪比乘以 9 個活塞，9 個是推論。下一列的兩段錄音與它相符，但引擎型號就是從這個音推算的，不算獨立的證明 |
| 符合 1.90 倍的客艙錄音：慢車時只有 1 倍與 1.90 倍明顯，2 kHz 那一段比總音量低 24 到 26 dB | 【確認】[729477](https://freesound.org/people/Ryding/sounds/729477/)（Ryding，CC BY 4.0）、[853381](https://freesound.org/people/George_Papargyris/sounds/853381/)（George_Papargyris，CC BY 4.0） |
| 啟動：N2 20 到 25% 時轉軸低鳴最強；N2 約 31 到 55% 有一段 23 到 25 秒的低吼，140 升到約 195 Hz，不跟 N2 成比例 | 【單一】729477 |
| neo 的 PTU 加了兩個阻尼器，地面上的吠叫聲明顯變小；小多少沒有數字 | 【確認】[50skyshades](https://50skyshades.com/news/manufacturer/airbus-silences-the-a320s-barking-dog)、[The Points Guy](https://thepointsguy.com/airline/why-airbus-planes-sometimes-bark/) |
| 電動液壓泵約 1,192 Hz，開動後沒有長滑音 | 【確認】[249439](https://freesound.org/people/blaukreuz/sounds/249439/)（CC0）、[729456](https://freesound.org/people/Ryding/sounds/729456/)，都是舊款 A320 |
| 襟翼馬達約 560 與 1,120 Hz，運轉中下降 3 到 5% | 【確認】249439、729456、[494825](https://freesound.org/people/ralphloop/sounds/494825/)（CC0），都是舊款 A320 |
| 客艙鐘聲：494 Hz | 【確認】[245851](https://freesound.org/people/Shamrock132/sounds/245851/)（CC0）、F1 |
| 客艙鐘聲：494 Hz 之前約 1.03 秒有一聲 587 Hz | 【單一】245851 |
| 柴油電源車：267、533、900、3,200 Hz 的固定音 | 【單一】[615556](https://freesound.org/people/alex36917/sounds/615556/)（CC BY 4.0） |
| 松山旁國道一號的頻譜 | 【單一】[aporee 21909](https://archive.org/details/aporee_21909_25459)（吳燦政，CC BY 3.0） |

示意：各層的音量、低吼的 3 與 4 倍音（為手機加強）、進氣門馬達的音高、APU 在座艙內的音量，以及 PTU 降 6 dB。

### 各個地方有多大聲

網站的音量只保留真實差距的一部分：座艙內的變化約 40%，內外之間約 20%，機外各視角之間約 50%。否則手機上座艙會聽不見，或引擎旁太大聲。

| 事實 | 可信度 |
| --- | --- |
| A320 座艙一趟飛行平均 74 dB(A)（A320-111，不是 neo） | 【單一】[Inter-Noise 1996](https://generic.wordpress.soton.ac.uk/isvr-new/wp-content/uploads/sites/422/2022/07/Inter96air.pdf) |
| 六種客機的前座與觀察員座位只差 −1 到 +5 dB，A320 是 0。所以座艙內各視角音量相同 | 【單一】同上 |
| 滑行中的 A320neo 引擎：由倫敦蓋威克機場的量測推算，雙發慢車在引擎旁約 99 dB(A)，機身前後約 87 到 91 | 自行計算，誤差約 3 dB。[Gatwick PEIR 附錄 14.9.3](https://www.gatwickairport.com/on/demandware.static/-/Sites-Gatwick-Library/default/dw3e8b36c6/images/Corporate-PDFs/Northern-Runway/PEIR_VOLUME_3/APPENDIX_14/peir-appendix-14.9.3.pdf) |
| APU 81 dB(A)（A300，30 m）；電源車約 72 dB(A)（10 m） | 【單一】[EPA](https://nonoise.org/epa%20index/roll7/roll7doc2.pdf)，不是 A320 |
| 內外音量建議只差 2 LU，靠音色分別 | 【單一】[微軟飛行模擬 2024 混音標準](https://docs.flightsimulator.com/msfs2024/retail/sound/audio-mixing-standards/index.md)，是模擬器的做法 |
| 機身擋住引擎時小 2 到 3 dB，因為聲音從機腹下繞過去；地面反射也被擋住時約 7 dB | 自行計算，沒有實測 |

其餘數字（每個地方的目標音量、APU 傳進座艙的悶度、液壓泵與襟翼馬達的位置）都是示意。

## 6. 臺北松山機場（RCSS）

| 項目 | 數據 | 可信度 |
| --- | --- | --- |
| 跑道 | 10／28，單一跑道 | 【確認】T1、W1 |
| 尺寸 | 2605 × 60 m，混凝土與瀝青 | 【確認】T1、W1（寬度與鋪面僅 T1） |
| 真方位 | 092.22°／272.24° | 【確認】T1；由跑道頭座標計算亦為 092.23° |
| 跑道頭座標 | 10：25°04′12.18″N 121°32′22.64″E；28：25°04′08.89″N 121°33′55.53″E | 【單一，官方】T1 |
| 機場標高 | 18 ft；跑道頭 13 ft（10）與 14 ft（28） | 【單一，官方】T1；W1 寫 16 ft，以 T1 為準 |
| 磁差 | **西偏 5°（2025）**，每年向西增加 0.03° | 【確認】T1；N1 計算 2026 年底為西偏 5.1° |
| 進場燈 | 10 跑道：SSALR，720 m，高強度。28 跑道：沒有列出進場燈，有白色跑道頭識別閃光燈 | 【單一，官方】T1 |
| PAPI | 兩端皆在左側，3° | 【單一，官方】T1 |
| 跑道燈 | 跑道頭綠色並有翼排燈；邊燈白／黃，間距 60 m；中心線燈白、白紅相間、紅，間距 30 m；末端紅色 | 【單一，官方】T1 |
| 滑行道燈 | 邊燈藍色；部分滑行道有中心線燈與跑道警戒燈；無停止線燈 | 【單一，官方】T1 |
| 機場燈標 | 白／綠交替，每 4 秒 | 【單一，官方】T1 |
| 攔阻系統 | 10 跑道末端外有 EMAS | 【單一，官方】T1 |
| 停機位導引 | 4–11 號位有雷射自動停靠導引 | 【單一，官方】T1 |
| 宵禁 | 民航機 23:00–06:00（臺灣時間）不得起降，緊急情況除外 | 【單一，官方】T1 |

周邊：

- 位於臺北市區東北方約 4.8 km（官方定義之參考點），民用與空軍基地共用；跑道下方有復興北路地下道。【單一】T1（距離、軍用停機坪）、W1（地下道）
- 因地形與障礙物列為特殊機場。東側（28 跑道進場端）的障礙物遠高於西側，最高一處建物標高 624 ft。【單一，官方】T1
- 台北 101 興建時調整過部分離到場程序。【單一】W1
- 停機坪地勤作業、建築外觀與夜間燈光分布：【未驗證】，場景為示意。

**航向提醒**：真方位與磁方位相差約 5°。座艙儀表顯示磁航向；場景以 88 號停機位公布的真方位 182.22° 擺放飛機，儀表顯示約 187°。

## 7. 引擎、液壓、操縱面與地勤

| 項目 | 數據 | 可信度 |
| --- | --- | --- |
| LEAP-1A26 地面慢車 | N1 20.1%、N2 70.2%（F2 約為 19%、68%） | 【單一】F1 |
| 慢車 EGT | F2 約 520 °C，F1 的表為 330 °C；程式採 520 °C | 【衝突】，示意 |
| 慢車燃油流量 | 每具約 290 kg/h | 【單一】F2 |
| 100% 轉速 | N1 3856 rpm、N2 16645 rpm；上限 101.0%（3894 rpm）、116.5% | 【單一，官方】E3；L1 換算為 3855 |
| EGT 限制 | 地面啟動 750 °C、起飛 1060 °C、最大連續 1025 °C | 【單一，官方】L1 |
| 滑油 | 溫度連續上限 140 °C；慢車壓力至少 17.4 psid | 【單一，官方】L1 |
| 啟動過程 | N2 約 16% 起供油與點火、28.5% 點燃、50% 起動機脫離；全程約 1 分鐘 | 轉速【單一】F1；時間【單一】F2 |
| 液壓 | 正常 3000 psi；每秒上升 500、下降 150 psi；引擎泵在 N2 40–45% 之間開始供壓 | 正常壓力【確認】F1、F2；其餘【單一】F1 |
| PTU | 壓差超過 500 psi 啟動，低於 250 psi 停止 | 【單一】F1 |
| PTU 能把壓力帶到多少 | F1 用另一側的 90%，差距永遠在 250 psi 以上，PTU 不會停。本站用 92%；PTU 工作過以後，沒有東西用到那個系統的壓力時保持不降，讓它休息 | 示意 |
| 縫翼／襟翼角度 | 0：0/0；1：18/10（地面 1+F）；2：22/15；3：22/20；FULL：27/40 度 | 【單一，官方】E1 |
| 縫翼／襟翼速度 | 兩套液壓時每秒 1.35／1.1667 度，一套時減半 | 【單一】F1；沒有找到公開的全程時間 |
| 機身尺寸 | 全長 37.57 m、翼展 35.80 m、輪距 7.59 m、軸距 12.64 m；機外模型用到的 31 個尺寸、出處與容許差在 `scripts/aircraft/dimensions.mjs`，沒有列入的外形都是示意 | 【單一，官方】A4 |
| LEAP-1A 位置 | 引擎中心距中心線 5.75 m，進氣唇口距機頭 11.14 m；唇口到主噴口前緣 4.23 m、到尾錐末端 5.44 m | 【單一，官方】A4 圖 2-12-0-991-055 |
| 駕駛艙玻璃 | 六片：左右各一片風擋、一片可滑開的側窗、一片固定的後側窗；多層玻璃，通電加熱 | 【單一】玻璃製造商 PPG 的[滑窗](https://www.airframer.com/news/release/ppg-introduces-qualified-redesigned-sliding-cockpit-windows-for-a320-family)與[維修](https://www.ppg.com/en-US/aerospace/a320-sliding-side-and-aft-window-repair)說明。反射率、透光率、弧度與黑色封邊的寬度沒有找到公布值，都是示意 |
| 窗框外的黑色「面罩」 | A320neo 上依航空公司的塗裝而定，不是每架都有；本專案的塗裝沒有畫 | 【單一】[reisetopia](https://reisetopia.de/news/lufthansa-a320-maske/amp/)，網頁搜尋摘要 |
| 艙門位置 | 距機頭：1 號門 5.04 m、前貨艙 8.16 m、後貨艙 22.69 m、4 號門 29.53 m；貨艙門都在右側 | 【單一，官方】A4 |
| 起落架收放角度 | 主起落架向內 80°30′、前起落架向前 92°；主艙門地面維修開度 84°；鼻輪轉向左右各 75° | 【單一，官方】A4 圖 2-9-0、4-3-0。模型的主起落架用 81.1°，艙門才會與翼面齊平；艙門與支柱的先後次序與各段比例是上游模型的動畫，示意 |
| 舵面行程 | 升降舵向上 30°、向下 17°；水平安定面抬頭 13.5°、低頭 4°；副翼與方向舵各 25°；擾流板最多 50° | 【單一】A320 舊款引擎的事故報告（[KNKT PK-AXC](https://www.aaiu.ie/sites/default/files/FRA/KNKT%20Indonesia%20Final%20Report%20PK-AXC%20Airbus%20A320-216%20Air%20Asia%20PT%20Indonesia%202015-12-01.pdf)、[NTSB DCA19LA134](https://data.ntsb.gov/Docket/Document/docBLOB?ID=10016489&FileExtension=pdf&FileName=DCA19LA134+-+Ops+HP+Group+Factual+-+FINAL-Rel.pdf)、[華沙 1993](https://rvs-bi.de/publications/Incidents/DOCS/ComAndRep/Warsaw/warsaw-report.html)）；方向舵只有[飛行員論壇](https://www.pprune.org/tech-log/379520-rudder-limit-based-airspeed.html)引用手冊。逐項列在 `src/aircraft-moves-logic.mjs` |
| 反推滑套行程 | 0.50 m | 示意：上游模型 |
| 地勤接點 | 外部電源在機頭下方 2.55 m 處；加油接頭在右翼；加油每分鐘最多 1250 公升 | 【單一，官方】A4 |
| 可用燃油 | 19,050.9 kg：兩翼 12,427.8、中央 6,623.1 | 【單一，官方】E1 |
| LEAP-1A 地面慢車危險區 | 進氣口半徑 2.9 m；排氣區自噴口向後 38.7 m | 【單一，官方】A4 |
| 啟動引擎的手勢 | 右手舉到頭的高度畫圈，左手舉高指向要啟動的引擎 | 【單一】英國 [Rules of the Air Regulations 2007 附表 1 第 62 條](https://legislation.gov.uk/uksi/2007/734/schedule/1/paragraph/62/made)第 9 項（官方法規）；其餘姿勢為示意 |
| 啟動次序 | 先 2 號、後 1 號。傳統理由是 2 號引擎帶動黃色液壓，也就是停留煞車的來源 | 【未驗證】只有飛行員論壇與訓練卡片；部分航空公司現在先啟動 1 號。本專案兩種次序都能啟動，引導採先 2 後 1 |

滑油量、滑油壓力與溫度的顯示值、啟動時的 EGT 峰值、停轉時間沒有找到來源，程式內標為「示意」。車輛與人員的動線、外形與作業時間也是示意。

## 8. 無線電回覆要等多久

| 情況 | 數據 | 可信度 |
| --- | --- | --- |
| 航路管制，管制員說完到機組開口 | 平均 2.7–3.3 秒，離散很大，多數偏短 | 【單一，官方】[FAA／Volpe 1991，Cardosi 與 Boole](https://rosap.ntl.bts.gov/view/dot/9082/dot_9082_DS1.pdf) |
| 機組開始複誦許可 | 塔台平均 0.44 秒、近場台 0.67 秒、區管中心 0.94 秒 | 【單一，官方】[NASA 2022](https://ntrs.nasa.gov/api/citations/20220007116/downloads/20220007116_Lutz_Aviation2022_NLP.pdf)，洛杉磯附近 257 筆 |
| 管制員回答機組的請求 | 沒有找到數據 | 【未驗證】 |

程式採用的範圍：簡短複誦 0.6–1.4 秒；要看一下或寫完 1.8–4.8 秒；管制員簡單回答 1.2–3.8 秒；要查詢或協調 2.4–7 秒，上限 8 秒。後兩項與各範圍的上緣是自行判斷。少數真實通話的停頓依報導的描述，寫在 `chatter-radio.mjs` 的 `pauseSource`。真實通話的出處逐段列在 `public/audio/chatter/NOTICE.txt`。

## 9. 真實時間（`timing-logic.mjs`）

程式裡的真實時間只放在 `src/timing-logic.mjs`，每一項都有數值、單位、可信度與來源代號。**接到模擬器的只有慣導、APU 與備用儀表**，網頁上其他的等待時間仍是舊的示意值。只取事實，沒有複製文字或圖。**沒有找到任何 A320neo／LEAP 的 FCOM 或 AMM 原文**；電腦自檢時間只有模擬器或無法引用的非官方資料。

可信度在本節沿用研究筆記的分級：**高**（廠商或主管機關的公開資料，已重新核對）、**中**（直接量測、非官方整理或模擬器引用的實測資料，但有型號、版本或獨立性的疑問）、**低**與**低–中**（只有模擬器、論壇、學習卡，或來源互相矛盾）、**示意**（沒有來源，本專案自己選的值）。

### 來源

F1、F2、F3、A4 見上方來源清單。本節的 F2 另含 [A32NX 新手指南的啟動程序](https://docs.flybywiresim.com/pilots-corner/a32nx/a32nx-beginner-guide/starting-the-aircraft/)（警告電腦約 50 秒）與 [APU 面板頁](https://docs.flybywiresim.com/pilots-corner/a32nx/a32nx-briefing/flight-deck/ovhd/apu/)。

第三方網站上傳的手冊一律不引用。公開來源給出相同數值時引用公開來源；公開來源沒有、或數值不同時，保留原數值，標 **示意**、來源代號 UNOFFICIAL，不附連結與文件名稱。

| 代號 | 內容 | 備註 |
| --- | --- | --- |
| H1 | [Honeywell，ADIRS 產品頁](https://aerospace.honeywell.com/en/products/navigation-and-sensors/air-data-inertial-reference-system)：第三代對準「通常 5 到 7 分鐘」 | 廠商公開資料，沒有寫緯度與機型；2026-12-24 讀的是搜尋結果的摘錄，原頁當時打不開 |
| R2 | [FlyByWire aircraft](https://github.com/flybywiresim/aircraft) 的 APU 與 ADIRS 程式與 APS3200 資料（同 F3 的專案） | 模擬器；GPL-3.0，只作事實參考 |
| R6 | [EASA／DGAC AD F-2004-117 R1](https://ad.easa.europa.eu/blob/easa_ad_2005_4752_F20041171tb.pdf/AD_F-2004-117R1_1) | 官方 |
| R7 | [FlightGlobal，2016-02，CFM 談 50 秒啟動](https://www.flightglobal.com/cfm-claims-50-second-start-up-time-for-a320neo-engine/119550.article) | 廠商公開發言 |
| R8 | [AviationHunt，LEAP-1A 啟動與關車](https://www.aviationhunt.com/?p=8653) | 非官方 |
| R9 | [學習卡，CEO／NEO 引擎對照](https://brainscape.com/flashcards/engines-7192182/packs/11601526) | 非官方 |
| R10 | [部落格，引用 DSC-21-10-50](https://avistory.tistory.com/entry/PACK-and-ENGINE-STARTING-SYSTEM-DSC-21-10-50-P-210) | 非官方，未寫引擎型號 |
| R11 | [DLR，A320 起落架阻力](https://elib.dlr.de/214681/1/deiler-fezans-2025-modeling-of-the-a320-landing-gear-drag-during-their-extension-and-retraction.pdf) | 影片與飛行數據 |
| R12 | [HAW Hamburg 論文，過站時間量測](https://www.fzt.haw-hamburg.de/pers/Scholz/arbeiten/TextRico.pdf)，表 A.4–A.23 | 影片平均，多為 A319、737，不是 A320neo |
| SIM | 模擬器的行為，研究筆記沒有指明版本 | 一律視為低 |
| STUDY | 學習文件，研究筆記沒有指明出處 | 一律視為低 |
| OWN | 沒有來源，本專案自選 | 示意 |
| UNOFFICIAL | 網路上可見的非官方資料，無法引用，僅供示意 | 示意 |

A4 在本節指 2026-07 修訂版的 5-2-0、5-3-0 節（地勤典型時間，各公司實際時間不同）。

### 衝突

保留表中數值，以下是公開來源的不同說法（F1、F3 為上方列出的修訂）。

| 項目 | 本表 | 公開來源的說法 |
| --- | --- | --- |
| 慣導對準時間算式 | 依緯度，松山 331 秒 | H1 通常 5 到 7 分鐘，331 秒在範圍內；F3 算式相同；F1 用另一條二次式。舊型慣導的非官方資料多為 7 到 10 分鐘 |
| 姿態可用 | 30 秒 | F3 28 秒；F1 20–25 秒 |
| 航向可用 | 300 秒 | F3 在剩餘時間少於 120 秒時（松山約 211 秒） |
| ON BAT 燈 | 2 秒後亮 5 秒 | F3 10.5 秒後亮 5.5 秒；F1 立即亮 5 秒 |
| 快速對準 | 30 秒 | F3 180 秒 |
| 顯示器自檢 | 15 秒 | F3 預設 15 秒；F1 35–40 秒 |
| 警告電腦自檢 | 50 秒 | F2 約 50 秒；F3 程式 5 秒 |
| FMGC 自檢 | 120 秒 | F3 30 秒 |
| FCU 自檢 | 10 秒 | F3 4 秒 |
| APU 進氣門打開 | 20 秒 | F3 6–12 秒；F1 12 秒 |
| APU 引氣後冷卻 | 120 秒 | F1、F3（APS3200）120 秒；F2 寫 60 秒；兩個非官方整理都寫 60 到 120 秒 |

2026-12-24 又上網查過一輪。FCU 10 秒、MCDU 45 秒、警告電腦 50 秒、FMGC 120 秒、備用儀表 90 秒，都有不只一份非官方資料寫相同的數字，所以數值不改；沒有找到可以引用的公開來源，仍標示意。LEAP-1A 慢車暖車與關車前冷卻各至少 3 分鐘，R8 相同。主要顯示器的自檢時間、APU 進氣門打開的時間仍沒有找到真機資料。

### 只能當示意的項目（低、低–中、示意）

- 慣導：`alignAtEquator`、`alignFormulaMaxLatitude`、`alignHighLatitude`、`alignPolarMinLatitude`、`alignPolar`、`attitudeValid`、`airDataValid`、`headingValid`、`onBatDelay`、`onBatLamp`、`fastAlign`、`fastAlignWindow`。對準中移動飛機就重新開始，也是示意（沒有真實的門檻與時間）。
- 電腦：`displayTest`、`displayOffKeeps`、`warningComputerTest`、`mcduTest`、`guidanceComputerTest`、`fcuTest`、`standbyTest`。其他電腦斷電多久都重新自檢，是示意。
- APU：`apuSelfTest`、`apuFlapOpen`、`apuCooldown`、`apuSpoolDown`、`apuStopN`、`apuFlapCloseN`、`apuFlapClose`。冷卻中再開 MASTER 就繼續運轉、沒有電時進氣門停在原位、停轉中重新啟動時轉速繼續依停轉曲線下降直到啟動曲線超過它，是示意。
- 引擎：`engineFuelOnAt`、`engineIgnitionN2Min`、`engineIgnitionN2Max`、`engineLightOffAt`、`ignitionOffN2`、`ignitionOffAt`、`coldMotoring`、`engineSpinDown`、`engineStopped`、`engineNoAirAbort`、`egtCoolingTau`、`oilWarmingTau`。啟動總長之內的各個時間點都不可靠。
- 引氣、液壓、操縱面、艙門、起落架：`ductPressure`、`apuBleedValve`、`crossBleedValve`、`packReopen`、`hydraulicPressureUp`、`ptuAfterCargoDoor`、`slatsToOne`、`slatsToFull`、`flapsToFull`、`spoilerTravel`、`surfaceDroop`、`surfaceRecover`、`doorTravel`、`cargoDoorTravel`、`gearRetract`。
- 地勤：`clearanceArrive`、`clearanceWork`、`clearanceLeave`。

### 不模擬

油量、CIDS、RMP、VHF、AEVC 的通電自檢，熱引擎的啟動前冷轉，以及兩具啟動的固定間隔（沒有這樣的秒數）。

## 10. 後推、滑行與起飛（規則已寫好，網頁還不能使用）

程式在 `airport-logic`、`tow-route-logic`、`motion-logic`、`flight-logic`、`takeoff-*-logic`、`engine-power-logic`、`departure-*-logic`、`reservation-logic`。**不是性能資料，不可用於飛行。**

### 機場位置

| 項目 | 數據 | 可信度 |
| --- | --- | --- |
| 停機位、滑行道中心線點、跑道頭、障礙物 | 採 AD 2.8、2.10、2.12 的座標；第 05/26、06/26（2026-12-24 生效）與 01/27 版相同 | 【單一，官方】T1 |
| N2／CC 交點 | 表列 25°00′03.02″N，離兩條滑行道 7 km 以上，應為 25°04′03.02″N 的筆誤 | 依相鄰點推定；測試會檢查 |
| W 與 WH／W 兩點 | 表列座標在航圖畫出的中心線、邊線與燈以南約 7 m；路線依航圖 | 【衝突】T1 表與圖 |
| W 的轉角、等待點標線、圍籬與建築 | 由航圖量得，與已公布的點擬合後誤差約 3 m 以內 | 【單一，官方】T1，量測 |
| 全部停機位、直升機停機位 | 機頭位置採 AD 2.8；朝向由航圖讀出 | 【單一，官方】T1 |
| 圍籬、跑道南北兩側的建築 | 由航圖量得，建築約 1 m、圍籬約 2 m；與 T2 一致，但 T2 的北側圍籬在 u 447–486 較靠外，採航圖。圍籬高 9 ft，東端 8 ft。建築高度與外觀為**示意** | 【確認】T1、T2，量測 |
| 地面車輛道路、周界道路、航廈前車道與中島 | 航圖沒有畫，由 T2 量得，約 2 m，小物件的角落約 3 m；圖是 2016 年的，之後可能改過。北側周界道路在 u 443–504 依航圖的新圍籬往內移，為**示意** | 【單一，官方】T2，量測 |
| 航廈一深 87 m；攔阻床 122.2 × 69.1 m，起點在跑道 10 末端後 111 m | 攔阻床左右置中為**示意** | 前者 T1、T2，量測；後者【單一，官方】T1 |
| 停機坪草地、東南側一段圍籬、燈桿位置、市區街道與房屋、車輛實際走法（包括在 86–90 號機位機頭道路西端的空地迴轉） | 沒有來源，**示意** | — |
| 滑行道寬度 | N1 30 m；CC、W 23 m | 【單一，官方】T1 |
| 鋪面外形：W 靠跑道處的寬闊區、CC 靠跑道與 W 的轉角、3 號停機坪；CC 的等待點標線 | 由航圖量得，誤差約 3 m 以內。3 號停機坪的東界是我們自己切的 | 【單一，官方】T1，量測；東界為**示意** |
| 跑道標線的位置：跑道頭線條、10／28、瞄準點、著陸區、中心線 | 由航圖量得；線寬與數字的大小、筆畫沒有公布 | 位置【單一，官方】T1，量測；大小為**示意** |
| 滑行道燈 | 邊燈藍色；W、CC、N1 有中心線燈（綠色）。間距沒有公布，直線取約 30 m 與 15 m，彎道較密，和航圖上的燈位相近 | 有無與邊燈顏色【單一，官方】T1；間距與高度為**示意** |
| 可用起飛滑跑距離、加速停止距離、最小爬升率 | 2605 m、2656 m；跑道 10 離場 7 % 至 4000 ft | 【單一，官方】T1 |

### 後推與滑行

| 項目 | 數據 | 可信度 |
| --- | --- | --- |
| 前輪轉向與轉彎半徑 | 上限 75°；12 組半徑用來檢查外形。實際路線最多用到約 25° | 【單一，官方】A4 |
| 與鄰機的距離 | 翼尖最近約 7.4 m（87 號，停妥時就是這個距離）；離建築至少 12 m、圍籬 31 m | 由 T1、A4 計算 |
| 開始移動的阻力 | 重量的 4 %；LEAP-1A 每具慢車引擎 825 daN（PW1100G 才是 750）；拖桿安全銷 9425 daN。79 t、兩具運轉、起步加速時約 67 kN | 【單一，官方】A4；最後一項由上列數值計算 |
| 後推速度 | 1.2 m/s；前輪轉超過約 4° 時 0.9 m/s，讓翼尖旁的人走得上（約 1.5 m/s）；加減速 0.25／0.3 m/s²。全程約 125 秒 | **示意**。U3 只說不應快過步行人員；T2 與 T3 規定最快 5 km/h（1.4 m/s） |
| 航機拖車 | 5.07 × 2.26 × 2.03 m，軸距 2.16 m；拖桿 5.49 m（鼻輪軸到插銷取 5.5 m）。拖桿跟著鼻輪轉，拖車跟著插銷走：桿對飛機最多約 25°，車對桿最多約 31°，離機鼻最近約 0.56 m | 尺寸【單一，製造商】[BISON D 370](https://www.goldhofer.com/fileadmin//downloads/BRO_AT/Data_Sheets/DSH_BISON-D370_EN-imp.pdf)、[A320 拖桿](https://www.tronair.com/products/a003817d)，只取數字；輪徑、輪距、掛鉤位置為**示意**；角度與距離由路線計算 |
| 拖車的種類 | 有空橋的機位（4 至 11 號）用無拖桿車，其他用拖桿車。無拖桿車的規則還沒有做；88 號位是拖桿車 | 哪些機位有空橋：【單一，官方】T1 航圖；松山現用車型沒有公布，種類為**示意** |
| 拖車的來去 | 停留煞車設定好才開來，也才接上；開到機頭前 8 m 先試煞；拖桿先接飛機、再接拖車，拆時相反；推完把拖桿掛到車後，停在耳機員旁，等飛機離開才直角穿越勤務車道 | 8 m、進出機坪走直角、5 km/h：T2；接上前先確認停留煞車（6.4.3 第 8、9 項）、次序與等待：T3；沒設定就不開來、半徑、停放處與各段秒數為**示意** |
| 地面人員 | 每側翼尖外 1 m 一人、耳機員在鼻輪左側 4 m；開始滑行前都離機身中線 25 m 以上 | 人數與不得站在鼻輪和拖車之間：T3、U3；距離為**示意** |
| 滑行速度 | 直線最快 8 m/s、彎道 4 m/s、轉彎側向加速度 0.4 m/s²、加速 0.3、煞車 0.4 m/s² | **示意** |
| 滑行推力 | 依重量、滾動阻力 0.015 與想要的加速度算出，不超過實際推力；64 t 時 N1 最高約 35 % | 由上列數值計算，**示意** |
| 後推方向 | T1 建議推到約 45°，讓飛機以自己的動力離開。我們推到與 N1 平行，滑行就從中心線開始；從 45° 起步機頭會先偏出中心線約 9 m | 程序不同，**示意** |
| 脫離後的步驟 | ENG MODE NORM、APU BLEED 關、APU 關、襟翼 1–3、NOSE 燈 TAXI。規則要求全部完成才滑行 | 次序為常見程序，**示意** |
| 離場前的燃油與高度 | 停機位至少 1,500 公斤、起飛前至少 1,000 公斤；到跑道約用 140 公斤（計算值），等待時每分鐘約 10 公斤。FCU 高度要高於示範結束的 3,000 呎 | **示意** |
| 預先占用的地面 | 主輪路線兩側 35 m（外形再加 15 m），到下一個停止點；推機車脫離與等待時到前方 45 m，包含推機車與地面人員；進入跑道後加上整條跑道 | **示意** |
| 推機車接上、脫離 | 31 + 103 秒、83 秒；塔台回覆 10 秒；後推後停穩 5 秒 | 前者【單一】R12（第 9 節）；其餘為**示意** |

### 起飛

| 項目 | 數據 | 可信度 |
| --- | --- | --- |
| 額定推力、慢車推力 | 每具 12,064 daN、825 daN | 【單一，官方】L1；A4 |
| 起飛 N1 | 84 % | **示意**：只有模擬飛行玩家轉述 |
| 推力與 N1 的關係、加速快慢、N2 與 N1 的關係 | 採 F1 的 LEAP-1A26 資料 | 【單一】F1；最後幾 % 放慢為**示意** |
| 推力隨速度與高度減少 | 採 B1 的公式，旁通比 11.1 | 【單一】B1、I1 |
| 燃油流量 | 推力 100、85、30 % 時每具 3100、2556、878 kg/h | 【單一，官方】I1 |
| 阻力係數、起落架與襟翼阻力 | 0.017、0.038（升力平方項）、0.017 | 【單一】O1 |
| 升力係數、最大升力、滾動阻力 0.015 | 使離地速度落在 O1 的統計範圍 | **示意** |
| V1、VR、V2、收襟翼速度 | 由上列最大升力與 CS-25 的餘裕算出；V1 比 VR 小 3 節，濕跑道小 12 節 | **示意，不是 Airbus 數字** |
| 重量 | 不含燃油 58 t，加上實際油量 | **示意** |
| 減推力 | 72 t 以下 78 %；更重或濕跑道用全推力；爬升 75 % | **示意** |
| 抬頭速率 | 每秒 3° | 【單一，Airbus】[Safety first](https://safetyfirst.airbus.com/tailstrike-avoidance/)，取自搜尋摘要，未讀到原文；最多抬到 10.5° 是**示意** |
| 機尾觸地 | 起落架壓縮時 11.7°，完全伸展時 13.5° | 【單一，官方】M1 |
| 煞車 | 乾跑道總減速度最多 10 ft/s²（A4）；濕跑道依 U2 (c) 200 psi 的公式乘 0.8 | 【單一，官方】；反應時間為**示意**，不計反推力 |
| 地面擾流板 | 放棄起飛時升到 50°，全程 1.4 秒；對升力與阻力的效果依實際角度 | 時間【單一】F1；角度與效果沒有來源，為**示意** |
| 慢車以上的 EGT | 慢車 520 °C 到起飛 N1 84 % 的 850 °C，中間為直線 | **示意** |
| 天氣 | 晴、多雲：乾跑道，3000 ft 結束；雨：濕跑道，450 m 入雲結束；霧：濕跑道，60 m 結束 | **示意** |
| 風、溫度、QNH | 090° 4 節、18 °C、1015，與示範 ATIS 相同；只檢查過這個天氣，所以不能選其他天氣 | **示意** |
| 單具引擎失效 | V1 前停下；V1 後由示範程式把另一具推到全推力，保持 V2 到 V2+10 節，1500 ft 起收襟翼，仍爬升到 3000 ft；不模擬偏航 | **示意** |
| 單具引擎失效的檢查 | 乾跑道在盡頭前達 35 ft，濕跑道達 15 ft；收起落架後爬升率大於 2.4 %，最後一段大於 1.2 % | 門檻採 CS-25.113、25.121；結果由 `tests/takeoff-trouble.test.mjs` 檢查 |
| 最大升力 | 升力不超過上列最大升力係數；示範把攻角限制在失速速度 1.05 倍以上 | **示意** |
| 最長時間 | 起飛開始 10 分鐘後一律結束示範 | **示意** |
| 航跡 | 沿跑道方向直線爬升到 3000 ft，不是公布的離場程序 | **示意** |

以 64、72、77、79 t 計算，離地距離約 1.35–1.75 km、35 ft 在跑道內、爬升率與加速度都在 O1 的 A320 統計範圍內；64 t 的離地速度比該範圍低，因為飛機較輕。結果由 `tests/takeoff.test.mjs` 檢查。

## 11. 手機上的操作手勢

只參考做法，沒有使用這些產品的圖文或程式，也沒有實際執行這些 App。

| 做法 | 依據 | 可信度 |
| --- | --- | --- |
| 旋鈕先點選、再轉動 | Aerofly FS 官方教學：[C172 觸控操作](https://www.aerofly.com/aircraft-tutorials/c172_cockpit/) | 【單一】 |
| 手柄也要先選取，拖曳一律看四周 | 使用者抱怨看四周時誤觸：[Aerofly 論壇](https://www.aerofly.com/community/forum/index.php?thread%2F29111-why-is-there-an-option-to-manually-disable-cockpit-interaction%2F=)、[Infinite Flight 論壇](https://community.infiniteflight.com/t/high-possibility-of-crashing-the-new-a321neo/1305151) | 個別使用者的說法 |
| 點兩下空白處回到起始畫面 | [X-Plane Mobile 手冊](https://www.x-plane.com/manuals/mobile/)、[Aerofly 論壇](https://www.aerofly.com/community/forum/index.php?thread%2F22154-camera-views%2F=) | 【確認】 |
| 放開才動作，移開就取消 | [WCAG 2.2 指標取消](https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation.html) | 標準文件 |
| 太擠的按鈕先拉近 | [Apple 手勢指引](https://developer.apple.com/tutorials/data/design/human-interface-guidelines/gestures.md)、[Shift 研究](https://projects.csail.mit.edu/hci-reading/papers/chi2007-vogel.pdf) | 【確認】 |
| 觸控目標大小 | [Google 建議 48 dp](https://support.google.com/accessibility/android/answer/7101858)、[WCAG 2.2 最低 24 px](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) | 標準文件 |

100 ms 名牌、每格 14 與 28 px、鄰居 32 px 內先拉近、拉近後 56 px 等數值是本專案的設計判斷，沒有真機資料。

## 12. 松山周圍的真實地面

資料由 `scripts/build-land.mjs` 產生，範圍、機場與觀看位置寫在 `scripts/land/taiwan.json`。

| 項目 | 內容 | 可信度 |
| --- | --- | --- |
| 跑道頭標高 | 10 跑道 13 ft、28 跑道 14 ft；兩端之間當成直線。同頁另載著陸區最高 17 ft、機場標高 18 ft，跑道中段的起伏沒有畫出 | 【單一，官方】T1 AD 2.12 |
| 高度，臺北市、新北市、基隆市 | 20 到 320 公尺一格，視遠近而定；來源是去除樹木與房屋的地面。最細的起伏磨平，每格最多移動格寬的 5%（近處 1 m） | G3；處理方式為本專案自訂 |
| 高度，其他地區 | 雷達量到的表面，含樹木；平地的屋頂與雜訊依規則去除，不是實測地面。和官方高程在邊緣約 400 m 內漸變相接 | G1；處理方式為示意 |
| 高程基準 | 官方高程為 TWVD2001，SRTM 為 EGM96；差別沒有換算，由漸變吸收 | 一般知識，未另查來源 |
| 空中看到的跑道 | 長 2,605 m、寬 60 m 為公布值；中線、邊線、跑道頭與瞄準點標線的尺寸依一般規格自訂 | T1；標線為示意 |
| 山頂 | 七星山 1,120 m、大屯山 1,092 m、小觀音山 1,066 m、面天山 977 m、磺嘴山 912 m、紗帽山 643 m、觀音山 616 m、象山 184 m；官方高程在公布位置 200 m 內相差 6 m 以內，做出來的低 2–15 m（40 公尺一格裝不下最尖的頂）。近處以外更粗，例如基隆山 588 m 低 15 m、北插天山 1,727 m 低約 34 m | 公布數字與位置多數取自維基百科與維基數據，沒有另外查官方來源 |
| 山稜線 | 與官方 20 公尺高程相比，仰角誤差的中位數與 95% 範圍：停機位 0.02、0.05 度；1,000 ft 0.02、0.04 度；3,000 ft 0.02、0.04 度。最大 0.08 度 | 本專案計算；只表示和 G3 的差別 |
| 水面 | 河湖取附近水面較低的四分之一，使它平整，相鄰兩點之間最多升高距離的 10%（窄谷裡一格會含到岸坡；10% 為自訂）；翡翠水庫定為 168 m（官方各圖幅的水位為 153.5–168 m），石門水庫定為 244 m（SRTM 的水面有雜訊） | G3、G1；水位取自資料本身，不是公告水位 |
| 顏色 | 兩年中取較清澈者；去除山坡明暗與空氣散射的量是由森林估計 | G2；調整量為示意 |
| 海岸與河道 | 10 m 類別圖的水面；寬 900 m 以上且連到外海的是海，其餘是河湖。寬度為自訂 | G2 |
| 光線折射 | 地球半徑乘 1.17 計算遮蔽 | 沿用原有場景的數值，示意 |

起飛 3,000 呎以內看不到的地方只保留大略的形狀與顏色。

## 13. 平板的航班、天氣與自動換頁

查閱日期：2026-12-24。以下網頁與文件都只看了搜尋結果的摘要，**沒有核對原文**，所以最高只標【單一】。

| 項目 | 內容 | 依據與可信度 |
| --- | --- | --- |
| 真的平板放什麼 | 起降性能、載重平衡、電子檢查單等 | [Airbus，Electronic Flight Bag](https://aircraft.airbus.com/en/newsroom/news/2021-02-electronic-flight-bag-the-new-standard)、[Flysmart+](https://aircraft.airbus.com/en/flysmart-0)，© Airbus，只作事實參考與連結【單一】。畫面與用詞自行設計，沒有參考任何公司的軟體畫面 |
| 哪個階段看哪一頁 | 見 [ARCHITECTURE](ARCHITECTURE.zh-TW.md) 的表 | 沒有找到公開標準，本專案自訂 |
| 班號 DEMOAIR 320 | 虛構，和塔台示範相同，不屬於任何航空公司 | 自訂 |
| 旅客 144 人、組員 6 人 | 每人連同行李 95 公斤，合計 13.7 公噸，等於起飛示範使用的酬載 | 人數為示意。95 公斤是成人 84 公斤加國內線託運行李 11 公斤：[歐盟航空營運規則 CAT.POL.MAB.100 的標準重量，英國民航局刊載](https://regulatorylibrary.caa.co.uk/965-2012/Content/Regs/08830_CAT.POL.MAB.100.htm)【單一】；頁面打不開，數字只來自搜尋摘要 |
| 計畫燃油 4.5 公噸 | 滑行 0.2、航程 1.7、應變 0.2、備降 1.3、預備 1.1 | 本專案估計，示意；沒有用性能資料計算 |
| 計畫時間 | 後推在 45 分鐘後的下一個整點或半點，10 分鐘後起飛，後推後 60 分鐘抵達 | 示意。訂票網站列出的松山到台東班次約 60 到 65 分鐘，機型是螺旋槳客機；沒有找到官方時刻 |
| 能見度的寫法 | 800 公尺以下每 50、5 公里以下每 100、10 公里以下每 1,000 公尺一級，往低取；10 公里以上只寫 10 公里 | [國際民航公約附約三，第 20 版勘誤](https://old.wmo.int/extranet/pages/prog/www/ISS/Meetings/IPET-CM_Marrakech2019/Documents/Annex%203_20ed_corr_01_en.pdf)【單一，官方】 |
| 只有高雲時不逐層報 | 能見度 10 公里以上，而且 5,000 呎以下沒有雲、沒有天氣現象。真的規定還要看該區最低安全高度與積雨雲，這裡沒有做 | [WMO-No. 782，2025 版](https://amc2.namem.gov.mn/uploads/content/WMO/WMO-782-2025_en.pdf)【單一，官方】；簡化 |
| 雲量的八分之幾 | 稀雲 1–2、疏雲 3–4、裂雲 5–7、密雲 8；圖示分別畫 2、4、6、8 | [SKYbrary，METAR](https://skybrary.aero/articles/meteorological-aerodrome-report-metar) 與美國氣象局的訓練教材【確認】 |
| 能見度低於 5 公里用琥珀色 | 提醒用，不是起降限制 | 本專案自訂；5 公里是一般所知的目視飛行下限【未驗證】 |
| 風 090 度 4 節、18°C、QNH 1015、露點 | 每種天氣都用同一組風、溫度與 QNH；露點 12 到 18°C，越濕越接近溫度 | 示意 |
| 起霧的能見度 | 窗外由 620 改為 500 公尺，和通播念的一致 | 示意 |

## 天空與雲（`public/assets/sky/`）

| 項目 | 做法 | 依據 |
| --- | --- | --- |
| 天色 | 圓形地球上的空氣、霾與臭氧，十六種波長；一次散射直接計算，多次散射用 Hillaire 2020（A Scalable and Production Ready Sky and Atmosphere Rendering Technique）公開的方法，程式自撰 | 方法與常數為一般知識，沒有重新核對原文 |
| 空氣的散射與眼睛對顏色的反應 | Fröhlich–Shaw 的近似式；Wyman 等人 2013 年對 CIE 1931 曲線的近似 | 同上 |
| 雲的形狀、高度與厚度 | 自創的亂數雲層，不是某一天的雲。雲量、雲種與雲底依天氣固定：少雲 FEW025、疏雲 FEW020 SCT035、多雲 FEW020 BKN100、陰天 FEW015 BKN025 OVC080、下雨 FEW010 BKN018 OVC030（量是「看起來」遮住天空的八分之幾）。雲底高低不齊，起伏的大小是示意 | 示意 |
| 雲的大小、厚薄與層數 | 對照松山機場 2021–2025 年的整點觀測與 58 張公開照片的量測調整；只取數值，沒有使用照片 | 示意 |
| 雲上的光 | 陽光走進雲裡的路徑與多次散射的近似 | 示意 |
| 畫面的明暗與飽和度 | 依照片常見的樣子調整，不是量測值 | 示意 |
| 夜空的光害、月亮位置 | 選定的值 | 示意 |
| 風 | 雲從東邊來，低雲 7 m/s、高雲 11 m/s | 示意 |
| 天氣 | 全部是虛構的，沒有連接任何氣象資料 | 示意 |

太陽的位置由地點、日期與時間計算（日期固定在七月下旬），所以下列方向可以查對：

| 時候 | 太陽在哪裡 | 從停機位（機頭約 150°）看 | 在跑道上看 |
| --- | --- | --- | --- |
| 七月日落（約 18:44） | 約 293° | 在飛機右後方，座艙窗外看不到太陽，只看得到被照亮的雲 | 朝 28（272°）時在前方偏右約 21°；朝 10（92°）時在後方 |
| 七月日出（約 05:16） | 約 67° | 左側窗 | 朝 10 時在前方偏左約 25° |
| 十月下旬日落（網頁目前沒有這個日期）（約 17:22） | 約 259° | 右側窗 | 朝 28 時在前方偏左約 13° |


## 尚未查證

- EXT PWR 的 ON 燈顏色、地平線顏色、ELEC 頁 EXT PWR 標題顏色：來源衝突。
- E/WD 是否有 EXT PWR 備忘。
- FCU 冷啟動初始值。顯示器自檢與 APU 冷卻時間只有模擬器的資料，見第 9 節。
- FCU 數字的實際顏色、各燈的實際亮度與色度。
- 控制器的實際操作力、行程與轉角（目前只有模型動畫值）。
- ADIRS 對準時間與緯度的原廠數據（廠商只公開「通常 5 到 7 分鐘」）。
- A320neo 的實際起飛 N1、V 速度、起落架收放時間，以及松山 88 號停機位的實際後推做法。
- 本文件沒有以實機、訓練模擬機或 Airbus 手冊驗證。

## 松山機場周圍：國道、街道、河岸與房屋高度

位置寫在 `scripts/surroundings.mjs`，以跑道 10 頭為原點、沿跑道的座標表示，單位公尺。國道約準到 5 m，街道、河岸與堤防線約 10 m。標「示意」的高度沒有公開資料，是自行假定的。

| 項目 | 數值 | 依據 |
| --- | --- | --- |
| 跑道與場景的夾角 | 跑道真方位 92.22°；舊場景以 92° 擺放，差 0.22°，跑道兩端差 5 m，國道穿過跑道延長線處差 15 m | eAIP；換算只用 `environment-logic.mjs` 的 `runwayToScene()` |
| 國道 1 號主線 | 在跑道中點北側約 380 m；路面海拔約 7–23 m，機場正北約 9–12 m | 73232 的位置；95016 的高度減 22.9 m（以路堤上的官方地面高程換算，約準到 1 m） |
| 路堤與橋梁段 | 路堤：u −950 至 −650、−550 至 0、1040 至 2200、3560 至 4300；其餘為橋梁 | 橋梁資料與地面高程；u −950 以西與 4300 以東為估計 |
| 南、北側高架橋 | 位置同資料；路面海拔約 15 m，跨越主線處提高到 19–27 m，寬 11 m | 位置依 73232；高度與寬度為示意 |
| 主線寬度、護欄、路燈 | 28 m、1.1 m、12 m | 示意 |
| 濱江跨越橋、大直橋、民權大橋 | 寬 5.5、39、25 m | 位置、長寬依 145817；高度為示意。大直橋沒有畫出橋塔，因為查不到公布的高度 |
| 復興北路車行地下道 | 只畫兩端引道與洞口，寬 22 m；南洞口往外移 10 m，避開場內道路 | 128938、128939；移動量在位置誤差之內 |
| 基隆河、堤防線、河濱公園 | 水面、公園與兩側堤防之間都不放房屋 | 河岸依 WorldCover；堤防線 121642、121985；公園 143902 |
| 房屋高度 | 各區一般 5–23 m，較高的一成 8–30 m | GHS-BUILT-H R2023A，並以 151936 抽樣核對新市區。單棟房屋的位置與外觀為示意 |
| 地面顏色（線性反射率，紅綠藍） | 航廈前停機坪 .226 .212 .181；其他機坪 .194 .185 .163；W 滑行道 .205 .197 .170；跑道 .072 .072 .067；河水 .055 .072 .062 | Sentinel-2 2020、2021 年度合成圖量得；草地扣掉藍色的霧 |
| 混凝土板塊 | 5 m 見方 | 示意：查不到松山機場公布的尺寸 |

署名（政府資料開放授權條款要求逐字列出）：

- 國道 1 號主線與兩側高架橋的位置（https://data.gov.tw/dataset/73232）：內政部國土測繪中心 2026 國道及省道（含快速公路以上等級）道路中線 1151110 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license
- 國道 1 號主線的路面高度，並核對位置（https://data.gov.tw/dataset/95016）：交通部高速公路局 2024 國道百公尺里程樁 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license
- 由里程樁高度換算路面高度（https://data.gov.tw/dataset/178729）：內政部 2026 2026年版全臺灣20公尺網格數值地形模型DTM資料 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license
- 街道的位置與寬度（https://data.gov.tw/dataset/156810）：臺北市政府工務局新建工程處 2025 臺北市寬度超過8公尺道路GIS圖資 2025-09 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license
- 橋梁的位置、長度與寬度（https://data.gov.tw/dataset/145817）：臺北市政府工務局新建工程處 2026 臺北市橋梁資訊 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license
- 復興北路地下道（https://data.gov.tw/dataset/128938）：臺北市政府工務局新建工程處 2026 臺北市隧道資訊 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license
- 復興北路地下道（https://data.gov.tw/dataset/128939）：臺北市政府工務局新建工程處 2026 臺北市地下道資訊 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license
- 堤防以內的範圍（https://data.gov.tw/dataset/121642）：臺北市政府工務局水利工程處 2026 臺北市河川區域線 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license
- 河濱公園的範圍（https://data.gov.tw/dataset/143902）：臺北市政府工務局水利工程處 2026 臺北市河濱公園 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license
- 堤防以內的範圍（https://data.gov.tw/dataset/121985）：臺北市政府工務局水利工程處 2026 臺北市堤防起迄點位資料集 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license
- 新市區較高樓房的樓層數，抽樣（https://data.gov.tw/dataset/151936）：臺北市建築管理工程處 2026 臺北市建築執照套繪圖 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license
- 河岸線，以及鋪面、草地與河水的顏色（https://esa-worldcover.org/en/data-access）：© ESA WorldCover project 2020, 2021 / Contains modified Copernicus Sentinel data (2020, 2021) processed by ESA WorldCover consortium. CC BY 4.0
- 各區房屋的一般高度（https://registry.opendata.aws/ghs-built-h/）：GHS-BUILT-H R2023A © European Union, European Commission, Joint Research Centre. CC BY 4.0
