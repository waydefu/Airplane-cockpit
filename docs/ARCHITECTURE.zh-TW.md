# 程式架構與維護指南

這份文件給要修改本專案的人。它說明每個模組負責什麼、資料往哪裡流，以及新增常見項目要改哪些檔案。操作方式請看[操作說明書](MANUAL.zh-TW.md)，數值來源請看[參考資料](REFERENCES.zh-TW.md)。

## 資料流

資料只往一個方向走：

```
點擊或滑動 3D 控制器／面板按鈕
        │  act(id, direction)、turn(id, steps)     src/app.mjs
        ▼
控制器登記表的 operate(state) ──► 系統規則        src/controls-*.mjs、src/*-logic.mjs
        │  advance(state, seconds)，只由 runner 呼叫
        ▼
唯一的飛機狀態 state                              src/sim.mjs
        ├──► 顯示器  displays-logic → displays
        ├──► 燈號與按鍵動畫  feedback-logic → feedback
        ├──► 聲音  audio
        ├──► 手機面板與引導  control-panel、ground-panel、guide
        └──► 機外畫面  outside → environment-outside、aircraft、ground
```

機外畫面有自己的模型與場景，第一次選機外視角時才下載。`viewer.mjs` 只認識 `viewer-outside.mjs`，後者用 `app.mjs` 交給它的 `importOutside()` 取得 `outside.mjs`；機內與機外不會同時繪製。

### 下載

所有程式與素材都走同一條路，不另外寫第二套：

- `download.mjs` 只有一個佇列。次序在 `download-logic.mjs` 的 `PRIORITY`：程式、開啟座艙所需、使用者剛要求的（機外視角、塔台示範）、最粗的地面、窗外場景與音效、機外才看得到的停機坪近景、清晰圖片、其餘。使用者剛要求的還在下載時，較不急的不會同時開始。它負責重試、續傳、雜湊與瀏覽器儲存。
- `code.mjs` 的 `PARTS` 列出每一批程式檔。匯入前先下載完，失敗才有機會重試。只有機外才用到的模組放在 `outside`，不會拖慢座艙；隨機對話放在 `chatter`，等其他檔案都到了才開始；繞機檢查放在 `walk`，等得夠久才下載。`tests/code.test.mjs` 會核對清單。
- three.js 有兩部分。核心與附加模組在 `public/vendor/`，由 `scripts/build-three.mjs` 製作。繪圖程式與貼圖解碼器因授權不由本站散布（見 LICENSE-REVIEW）：`library-hosts.mjs` 先問 cdn.jsdelivr.net，失敗就立刻問 unpkg.com，6 秒沒有動靜也一起問，先送來正確檔案的為準，兩邊核對同一組雜湊；下次先問上次有回應的那個；都失敗才照一般規則重試並在畫面說明。匯入失敗無法換來源，所以 `code.mjs` 先下載並單獨匯入繪圖程式，再交給 `three.mjs`；在那之前只有核心能用，離場流程就是這樣，它可能比座艙先載入。
- `index.html` 的匯入表替和 three.js 版本有關的七個模組（`code`、`download`、`download-logic`、`textures`、`land-store`、`library-hosts`、`three`）的網址加上 `?three=版本`，更新 three.js 時一起換；少了一個，舊的 `library-hosts` 會配上新的匯入表，同一頁就有兩份 three.js。之後若改到彼此依賴的模組而 three.js 沒有換版本，網址不會變，這個保護就沒有作用，要另外處理。發布後十分鐘內，瀏覽器可能還留著舊的模組，它們不會用新的匯入表；換了網址就一定拿到新的。反過來，舊網頁遇到新的 `code.mjs` 會說「版本不一致」並重新載入網頁。
- 圖片先小後大由 `small-pictures.mjs` 與 `textures.mjs` 處理。機外的飛機與地勤整份下載，因為使用者正在等。
- 每一部分以 `progress.start()`、`done()`、`fail(…, 重試函式)` 回報。左上角的狀態列與「診斷」清單都由 `loading.mjs` 依此顯示；新增一部分時，在 `progress-logic.mjs` 的 `LABELS` 加名稱即可。重試函式收到 `true` 表示網路恢復後的自動重試：只能補下載，不能換視角。
- 使用者想看的機外視角只記在 `app.mjs` 的 `wish`。下載中斷、3D 畫面重建、GPU 中斷或換新網頁之後，都從那裡接著做；選座艙視角或確定失敗才會清除。
- 真實地面（`public/scenery/taiwan/*.land`）依眼睛的位置決定要抓哪些檔。清單、背景程式或最粗的一層失敗時，`environment.mjs` 改用三張舊的全景圖（市區的三張圖這時讓出記憶體，地面回來後再載入），並列出原因與「重試」；細的檔案失敗時，粗的地面留著。地面已啟動過（`land.started`），「重試」只補失敗的檔案；還沒啟動完成，則整個重新開始。
- 大小與雜湊寫在各素材的 JSON 清單，不寫進程式。內容與清單不符時，清單會略過瀏覽器快取重讀一次；網站在下載途中更新，靠這一步就能恢復。

三條規則：

1. 只有 `operate()`、`selectPosition()`、`turnControl()`、`adjustFcu()`、`requestService()`、`operateDoor()`、`operateTablet()`、`advance()` 可以改變狀態。使用者做的都經過 `app.mjs` 的 `change()`；時間造成的只來自 `time-control.mjs` 的 `runner`，經過 `timePassed()`。天氣另由 `setWeather()` 寫進 `departure`，它是設定，不存進飛行。
2. 畫面、聲音和燈號只讀取狀態，不保存自己的一份。
3. 選定的目標（例如 FCU 高度）和實際狀態分開存放，畫面不得把前者畫成後者。

`*-logic.mjs`、`controls*.mjs`、`sim.mjs` 不使用 three.js 和 DOM，所以能直接用 Node 測試。依賴方向是「規則 → 控制器表 → 登記表 → 模擬器與介面」，不可反向，否則會形成循環引用。

### 保留飛機狀態

`state-save.mjs` 把 `state`、引導是否完成與完成的話是否看過、座位與機外視角寫進 `localStorage` 的 `a320-save`。時間、天氣與「要不要引導」本來就在設定裡，不重複存。

- **何時寫**：使用者動了東西之後 2 秒；只有飛機自己在變時每 15 秒；網頁進背景或離開時立刻。不隨畫格寫。
- **何時不蓋掉舊的**：這一次還沒動過任何東西之前。開場有上次的飛行時，開始新的要先回答一次；答了之後從冷艙開始，動第一個開關前重新整理仍找得回來，從別的起點開始則立刻存下新的。狀態等於冷艙時不留存檔；「重設為冷艙」會立刻刪除。
- **讀回來一律當作不可信**：`state-save-logic.mjs` 的 `RULES` 寫明每一項可以是什麼值。不合的那一項單獨丟掉，退回冷艙的值；彼此有關的一組（APU、每具引擎、每項地勤）互相矛盾時整組丟掉；版本不合或沒有狀態時整份丟掉。最後再跑一次 `settle()`，讓供電等規則修正後果。
- **新增狀態欄位**：在 `RULES` 加一行，否則 `tests/state-save.test.mjs` 會失敗。舊存檔缺這一項時用初始值，不必改版本。只有舊的值變成別的意思時才提高 `VERSION`。
- 載入失敗後自動換新網頁（`keepForReload`）用同一種格式與檢查。

#### 從後面的階段開始

`begin-state-logic.mjs` 不寫死任何狀態。它從 `initialState()` 出發，照 `guide.mjs` 的 `nextStep()` 與離場的 `openNeeds()` 說的去操作，用一般的規則推進時間，走到 `REACHED` 的條件成立為止。所以引導或離場多了一步，起點會自己跟上；多了一種需要人動手的事而它不會做，`tests/begin.test.mjs` 會失敗。

`run(goesOn)` 可以隨時停下，`begin-choice.mjs` 每次只做 8 毫秒就讓出，選好起點就先做，通常按下「進入」時已經好了。新增起點：`BEGINNINGS` 加一行、`REACHED` 加一個條件。

原則是**沒有人在的時候，飛機停在原地**：時間不往前跑，也不會自己做完。繼續之後，要等座艙打開或使用者動了東西才開始走，才不會在載入畫面後面偷偷做完。

| 進行中的程序 | 回來時 |
| --- | --- |
| APU 啟動、停轉 | 從離開時的百分比繼續 |
| 引擎啟動、停轉 | 從離開時的 N1、N2、EGT 與閥位繼續。供氣、供電、燃油照常檢查，條件不在就照規則中止。手柄與引擎狀態矛盾的存檔，該具引擎回到關閉 |
| 慣性系統 | 從已校準的秒數繼續。與旋鈕不符、不可能的內容，或沒有這一項的舊存檔，那一組從頭校準，不當成已完成 |
| 後推、滑行、起飛 | 回到同一個階段與位置，飛機停著等使用者繼續；起飛開始之後存的，回到跑道頭 |
| 地勤車輛與人員 | 從離開時的階段與進度繼續，加進去的油保留。「在等什麼」的文字重新計算 |
| 艙門、襟翼、液壓、引氣 | 從離開時的位置與壓力繼續 |
| 淨空確認 | 保留；有艙門打開時照規則取消 |
| 備用儀表 | 從已經過的秒數繼續；沒有直流電時照規則從頭來。它不算「進行中的程序」，不會讓螢幕一直亮著 |
| 平板 | 開關、頁面、第幾部分、飛行階段，這一頁是不是使用者自己選的，以及「停妥之後」是否完成過，都保留；頁面後來被拿掉時顯示第一頁，箭頭照常。舊存檔裡開著的頁面當成使用者選的；沒有頁名的舊存檔是檢查單 |
| 時鐘 | 照設定裡的時間走，不另外存 |
| 塔台、隨機對話 | 不保留 |

網頁只是在背景、沒有被系統關掉時不同：回來後最多補算 120 秒（`sim.mjs` 的 `MAX_CATCH_UP_SECONDS`），那是原有的行為。同時開兩個分頁時，後寫的算數；但自上次寫入後沒有新變化的分頁，離開時不會蓋掉另一個分頁寫的。

### 手機的螢幕與返回鍵

- `awake.mjs` 用 Screen Wake Lock 讓螢幕亮著：已進座艙、網頁看得見，而且 10 分鐘內有觸碰，或 `procedures-logic.mjs` 說有程序在跑，慣性系統校準的五分半也算。引擎慢車、不供油的冷轉（不會自己停）、車輛只是在等條件，都不算程序。被瀏覽器拒絕時 30 秒後才再問；不支援時設定裡不出現這個開關。
- `layers.mjs` 讓返回鍵關掉最上面那一層。瀏覽紀錄裡座艙占一筆，每個打開的層再各占一筆；關掉時退回去，不留多餘的。沒有層打開時，第一次返回只提示，再一次才離開。新增一個會蓋住畫面的元件時，在 `app.mjs` 的 `createLayers()` 依上下順序加一行。目前的次序是：關於、說明頁、時間的五段選擇、操作列、從別頁打開的步驟清單（回到那一頁）、面板、「退回」、隱藏的介面、部位卡。面板蓋住畫面，所以比「退回」先關，和 Esc 鍵一致。
- 每一層都是使用者碰了才打開，所以紀錄都在有觸碰時加入。Chrome 會略過沒有觸碰就加入的紀錄，不能改成在返回的當下補一筆。
- 用瀏覽紀錄而不用 `CloseWatcher`，因為 Safari 與 Firefox 沒有後者，同一件事不做兩套。

### 天空

- 雲與天色是事先慢慢算好的，手機只查圖，不在每個像素裡走進雲中。做法：`scripts/sky/` 產生自創的雲層，算出三張灰階圖（透過多少天空、陽光、天光），再依太陽高度算出五張 64×64 的顏色表。同一片雲因此能用在一天裡的不同時刻，顏色與亮度由表決定。
- 每種天氣的雲量、雲種與雲底只寫在 `sky-logic.mjs` 的 `PRESETS`；畫面、光和 ATIS 的文字都從這裡來。時刻只改變光與顏色，不換雲。改了雲量或雲底，要重新錄製通播（`scripts/build-atc.mjs --only`）；`atc.json` 記著每段錄音當時的文字（雜湊），`tests/atc.test.mjs` 會擋下不一致。
- 每片雲有三組光：從下方（太陽低於 2.6°）、從側面、從高處（14° 以上），由 `lightFor` 選擇；檔案寫在 `public/assets/sky/sky.json`。晴朗以外每種天氣都有兩到三層，各自移動：少雲、疏雲、多雲後面有卷雲，陰天與下雨後面是密閉的高層；疏雲、多雲、陰天、下雨前面再加低處的碎雲（`front`）。疏雲與多雲的卷雲不寫進報告：第三層要遮住天空八分之五以上才報。
- 圖是圓的：正中央是天頂，圓周是地平線，所以頭頂不會擠成一點，也沒有接縫。
- 場景的光也來自同一份表：霧與遠山的顏色、天光與陽光的色調、玻璃與水面的反射。太陽高時亮度沿用 `environment-logic.mjs` 的計算；太陽低時，天空的圖顯影得比較亮，地面、座艙與窗燈的亮度跟著它走。
- 陰天、雨和霧的白天，畫面照相機的做法曝光較久：多出來的倍數是 `environment-logic.mjs` 的 `longerUnderCloud()`，太陽 5 度以下不作用、24 度以上全開；太陽低時座艙的光是跟著曝光算的，提早開會讓座艙變暗。天空自己提亮多少是 `sky-logic.mjs` 裡 `MOOD` 的 `noon`。燈看不看得見（`darkFor()`）要先除掉這個倍數，否則雨霧天的飛機燈會消失。朝下、被遮住的面依 `outside-shine-logic.mjs` 的 `UNDERNEATH` 拿回一部分地面反射的日光，各種天氣都有。沒有太陽的白天，東西旁邊沒有影子，底下的柔和陰影由 `outside-contact-logic.mjs` 的 `CLOUDY` 決定，和夜晚用同一組形狀；晴天不畫。座艙白天的窗光是 `materials-logic.mjs` 的 `LIGHT.day`，天亮後才開始加，深夜沿用原來的數字。
- 天空的著色器直接輸出最後的顏色，不經過 three.js 的色調映射。其他物件仍用 ACES，所以表裡另有一份換算過的顏色給它們用；改曝光時兩邊要一起看。
- 先用小圖，再換清晰圖；換天氣或時刻時交叉淡入（使用者選的 3 秒、時間自然經過的 60 秒、減少動態效果時 1.2 秒）。一次最多留兩片雲。淡入時兩片雲用同一個混合後的陽光與天光，同一個畫面不會有兩種顏色的雲；只有高度差很多的雲受光才不同。
- 飄動：雲跟著風走，走到一片圖的盡頭之前，換成同一片雲的鏡像。風向與風速在 `CLOUD_WIND`。
- 離地飛行：雲底以下改用可以重複的雲塊（每塊 25.6 公里），進雲時眼前變白，出雲後從上方看同一片雲。前方那層低處的小雲只適合從地面看，爬升時會淡出。起飛示範爬升時會走到這裡。
- 從上方看、飛進雲裡，都沿著視線一層層把雲疊起來，沒有「表面」，所以沒有尖頂、硬邊與鋸齒。細節由 `storeys()` 按高度分層取自同一張雲塊圖；斜切一張平面圖會在雲壁上拉出條紋。
- 夜裡市區的燈從下面照亮雲：`cityGlow` 依太陽高度決定多強，`CITY` 是市區的方向，靠近市區與地平線的雲較暖；月亮的光另外加，仍偏藍。
- 只畫一個方塊。需要月亮、淡入或雲塊時，才換成對應的著色器；沒有用到的功能不花時間。

### 熱浪

- 不畫任何霧或煙。主畫面開始之前，`haze.mjs` 先把熱空氣後面那一小塊景物用同一批材質另外畫成一張小圖（含深度），再於主畫面裡把它彎著貼回去。主畫面的繪製不會中斷，也不複製主畫面。
- `haze-logic.mjs` 只讀實際狀態：APU 轉速與是否燃燒、進氣門的實際開度（`s.apu.flap`）、引擎 N1、EGT、燃油流量、風、飛機的方向與速度。`state.wind` 是 `{from: 真方位, knots}`，沒有時採塔台示範的 090/04。
- 小圖的點數上限在 `SHARES`：中等畫質是主畫面的 18%，超過就畫得較粗；低畫質不畫。減少動態、看座艙或彎折不到約三分之一點時也不畫。
- 小圖會把後方的飛機、地勤、機場與地面再送一次，重畫的那一張最多約多 35 萬個三角形，所以含小圖的畫面以 75 萬為上限（其餘仍為 45 萬）。省下來的方法：鏡頭不動時小圖每秒只重畫約 10 次，熱浪每秒動 30 次；鏡頭轉得快（每秒約 40 度以上）時熱浪淡出，不畫小圖。滑行時不沿用舊的小圖。
- 彎折角度刻意放大（`MAGNIFIED`），否則在手機上看不出來；同時有上限（`MOST`），太大時背景會碎成一塊一塊，看起來像煙。每個熱源用多少在 `SOURCES` 的 `share`：APU 只用 0.55，因為它後面常是天空與別架飛機，全用會把它們撕碎。
- 推力越大，引擎後方彎得越多（`TORN`）、越長、流得越快（`rush`），全部照實際 N1。
- 彎折的光也會讓背景稍微變亮或變暗（`LINES`，最多 20%，三個顏色相同），白色機身與素色地面前面才看得出來。這不是畫霧：沒有自己的顏色。後面全黑時仍然看不到。
- 熱空氣跟著飛機走：計算都在飛機座標裡，`viewer-pose.mjs` 的矩陣把它放進場景，離停機位幾公里也不會抖動。
- 夜裡亮窗與燈光反差大，彎折只留四分之三（`NIGHT_KEEPS`，示意；原本是一半，使用者要夜裡也清楚）。
- 離熱空氣不到 5 公尺的東西（例如自己的機身）彎得少，貼著的不彎，它的邊緣直接用主畫面，所以保持平滑。
- 從座艙回到機外、重設或讀回進度時，熱度直接照當時的狀態決定；離開機外就釋放小圖。

### 真實地面

- 開關只有一個：`environment.mjs` 的 `REAL_GROUND`。設為 `false` 就完全回到舊的全景圖。
- 高度的來源也只有一個設定：`scripts/land/taiwan.json` 的 `"heights"`。`"moi"` 是內政部 20 公尺 DTM，圖幅沒有涵蓋的地方自動用 SRTM，在圖幅邊緣約 400 公尺內漸變；`"srtm"` 則全部用 SRTM。署名、範圍與使用的檔案由建置寫進 `NOTICE.txt` 與 `index.json`。
- 座標：`land.mjs` 只知道「世界某一點在區域的哪裡、哪個方向是東」，由 `stand-logic.mjs` 提供。改用機場座標時，只換這個函式。
- 選塊由 `land-tiles-logic.mjs` 決定。網格疏密依畫面上的誤差選，三角形總數有上限。新塊以 0.5 秒的交錯網點淡入，舊塊在那之後才能釋放，所以檔案晚到也不會有洞。眼睛只要離開上次選塊的位置就重選，不論是飛過去或跳過去。
- 繪圖記憶體固定放 160 塊，三種畫質相同，切換時地面不會消失。次序是：現在要用的、正在淡出的、20 到 60 秒後要用的；放不下時，後者只先下載檔案。現在要用的也放不下時，切換距離自動縮短（起飛到 3,000 ft 的計算最多縮短 12%）。
- 最粗的一個檔（0.53 MB）排在其他窗外素材之前。它失敗時才改用全景圖；其他檔失敗只影響清晰度。
- 解開的塊只留 32 塊備用，其餘用到時再從已下載的檔案解開。
- 繪製次數：整片地面 1 次，淡入的半秒內 2 次。三種網格疏密都由同一片 16×16 的網格拼成（1、4 或 16 片），頂點位置與原來的網格相同，看不到的片不送去畫。
- 海面 1 次，只在有可能看到時才畫。它比地面塊的海低 3 公尺，只會出現在最後一塊之外；那裡比海平線遠時（停機位就是如此）不畫。規則在 `land-mesh-logic.mjs` 的 `seaInSight()`。
- 機場自己的圖只在離地 60 公尺以下顯示，那張圖是為地面高度的眼睛做的。再高就由地面的著色器畫出 10/28 跑道與標線：位置、長寬是公布值，標線是示意；滑行道、機坪與跑道號碼還沒有。
- 市區的樓房仍是 `city-*.ktx2` 預先算好的示意圖，只有在停機位附近正確，離開 90–420 公尺之間淡出。之後只有平面的街區圖樣，低空（約 1,000 ft 以下）看起來仍然太平。
- 國道 1 號、兩側高架橋、大直橋、民權大橋、地下道引道與國道旁的矮房屋是網格，不是圖：它們是 `airport.bin.gz` 裡的第 4 組，自成一次繪製，從停機位旁、跑道與空中都看得到，不隨距離淡出；鏡頭裡沒有它時（例如從座位朝機頭看）不畫。市區圖在它們後面留空；全景圖裡另有一份。地面高度在主線下方削低到 4.6 公尺（`scripts/surroundings.mjs` 的 `highestLand()`），因為 DTM 裡也有路堤。
- 場景的原點是 88 號停機位的駕駛艙，兩軸與跑道平行。跑道座標只用 `environment-logic.mjs` 的 `runwayToScene()`、`sceneToRunway()` 換算；要換停機位，改 `STAND` 之後整組素材（雲除外）都要重做。
- 瀏覽器儲存用不含雜湊的檔名，新版會取代舊版。

| 畫質 | 切換倍數 | 三角形上限 |
| --- | --- | --- |
| 省電 | 1.25 | 5 萬 |
| 均衡 | 1.5 | 7.5 萬 |
| 精緻 | 1.5 | 15 萬 |

| 項目 | 現在 | 計畫 | 依據 |
| --- | --- | --- | --- |
| 地面的繪圖記憶體 | 22.3 MB | 約 22 MB | 計算：160 塊 × 0.14 MB |
| 網頁記憶體（檔案加備用的塊） | 最多約 8.8 MB | 約 10 MB | 桌面瀏覽器飛行測試中的最大值 8.6 MB，全部檔案都在時 8.8 MB；一次大跳躍後可能短暫較高；不含瀏覽器自己與解碼器 |
| 每個像素讀圖，陸地 | 白天 5 次、夜間 5 次、晨昏 6 次；機場開闊的草地任何時候 5 次；機場邊緣 40 m 內、圍籬前 14 m 內草地與樹相接的像素最多 8 次 | 最多 6 次 | 數程式 |
| 每個像素讀圖，水面 | 5 次；岸邊同時有兩者的像素最多 10 次 | 最多 6 次 | 數程式 |

**都沒有在手機上量過。** 真實地面預設開啟是為了讓真機可以量；幀率與發熱要用內建的幀率測試確認，不合格就先改省電的倍數，再不行就關掉 `REAL_GROUND`。

## 模組

| 模組 | 用途 |
| --- | --- |
| `app.mjs` | 啟動與串接；`change()` 是狀態變更的唯一入口 |
| `sim.mjs` | 初始狀態、`operate`、`advance`、狀態摘要 |
| `electrical-logic.mjs`、`bleed-logic.mjs`、`engine-logic.mjs` | 電力、引氣、引擎的規則 |
| `apu-logic.mjs`、`apu-cycle-logic.mjs` | APU：按鍵、供電與文字；進氣門、啟動、冷卻與停轉隨時間的過程 |
| `hydraulic-logic.mjs`、`flight-controls-logic.mjs`、`fuel-logic.mjs`、`doors-logic.mjs` | 液壓、襟翼與擾流板、燃油、艙門的規則 |
| `inertial-logic.mjs`、`inertial-cycle-logic.mjs` | 三組 ADIRS：旋鈕位置、文字、各組現在提供哪些資料；一組慣導隨時間的校準過程 |
| `lighting-logic.mjs`、`exterior-lights-logic.mjs`、`fcu-logic.mjs` | 座艙燈光、外部燈光與雨刷、FCU 目標值的規則 |
| `rates-logic.mjs` | 隨時間變化的共用算式 |
| `timing-logic.mjs` | 真實時間表：每個飛機與地勤時間的數值、單位、可信度與來源代號；慣導校準的緯度算式。模擬器只用了慣導、APU 與備用儀表的時間 |
| `system-timer-logic.mjs` | 依真實時間推進的通電自檢與引擎暖機，含已完成比例與剩餘秒數。**尚未接到模擬器**，接上前模擬器仍用舊的短時間 |
| `controls.mjs` | 控制器登記表與查詢函式 |
| `controls-power.mjs`、`controls-engine.mjs`、`controls-hydraulic.mjs`、`controls-fuel.mjs` | 電力與引氣、引擎、液壓、燃油控制器的資料 |
| `controls-flight.mjs`、`controls-lights.mjs`、`controls-exterior-lights.mjs`、`controls-ecam.mjs` | FCU 與手柄、座艙燈光、外部燈光、ECAM 按鍵的資料 |
| `controls-kit.mjs` | 控制器資料共用的動作與燈號寫法 |
| `control-panel.mjs`、`panel-shapes-logic.mjs`、`panel-pages-logic.mjs` | 依登記表產生手機的「系統」面板；每種控制器的外形、位置名稱的擺放；一個分頁要分成幾張底板 |
| `panel-slide-logic.mjs`、`panel-slide.mjs` | 手指按住面板上的控制器時怎麼動；接到按鍵、手柄、旋鈕與橫向滑桿 |
| `ui.mjs`、`guide.mjs` | 介面元件；燈號文字與逐步引導的步驟表 |
| `public/phone.css` | 手機怎麼排，規則在檔案開頭 |
| `tools-rest.mjs` | 手機上沒在用的工具先收起來，留一個鈕叫回來 |
| `look-hints-logic.mjs`、`look-away.mjs` | 清單裡的「去看」：每件進行中的事從哪個視角看、看什麼；過去，再用「退回」回來 |
| `coach-logic.mjs`、`coach.mjs` | 引導列的文字：控制器在哪裡、何時打勾、何時讓開；顯示引導列 |
| `step-list.mjs` | 引導的全部步驟那一頁：打開、打勾，再回到原本的面板 |
| `guide-mark-logic.mjs`、`guide-mark.mjs` | 引導指到的控制器在 3D 畫面的什麼位置、有沒有被介面蓋住；它周圍的框。畫面停下來才出現，因為轉動中按下去只會停住畫面 |
| `time-control.mjs`、`time-view-logic.mjs` | 網頁的時間：擁有 `runner`；倍率怎麼說、何時出現 |
| `waits-logic.mjs`、`wait-chip.mjs` | 正在等什麼、排在第幾、好了怎麼說；角落的小倒數與它展開的清單，變綠時響一次提示音 |
| `bench-panel.mjs` | 「設定」頁的 20 秒幀率測試；下方放長時間測試，兩個不會同時跑 |
| `long-bench-logic.mjs`、`long-bench.mjs` | 長時間幀率測試：每段的結果、有沒有降速的跡象、可以複製的文字；開始、停止、讓螢幕亮著、複製 |
| `lights-order-logic.mjs` | 唯一的開燈清單：哪個燈、什麼時候、誰開、地勤在旁邊時能不能亮；離場的要求、開關的拒絕、平板與說明書都用它 |
| `signs-logic.mjs` | SEAT BELTS、NO SMOKING、EMER EXIT LT 的位置、什麼時候亮、OFF 燈與說明文字 |
| `start-checks-logic.mjs` | 啟動引擎的條件表；操作訊息與逐步引導共用同一份 |
| `engine-help-logic.mjs` | 還沒運轉的引擎下一步要按哪個開關，或只要等；離場列的「帶我去」用它。會中斷啟動的開關不會被指到 |
| `views.mjs`、`views-outside.mjs` | 機內視角表與鏡頭移動；機外視角表 |
| `viewer.mjs`、`performance.mjs` | 渲染生命週期；畫質分級、幀率與幀率測試 |
| `viewer-benchmark.mjs` | 效能測試：鏡頭自動轉動、連續繪製，最後交出結果 |
| `viewer-camera.mjs`、`viewer-light.mjs`、`viewer-surfaces.mjs`、`viewer-outside.mjs` | 機內與機外鏡頭、換視角的過程；座艙燈光；座艙材質的載入；機外視角的載入與切換 |
| `look-logic.mjs`、`look.mjs` | 座艙內轉頭與縮放的計算；轉頭、縮放與滑行 |
| `pointer.mjs`、`gesture-logic.mjs` | 3D 畫面上唯一的手指與滑鼠監聽；每根手指的用途（按、滑、看四周、縮放） |
| `aim-logic.mjs`、`grip-logic.mjs` | 控制器在畫面上的位置、太擠時怎麼拉近、不在畫面內或被操作列擋住時怎麼轉頭；選取後滑動多少算一格 |
| `grip-panel.mjs`、`markers.mjs` | 選取後的操作列、「退回」鍵與名牌；3D 裡的藍圈與可操作標示 |
| `interaction.mjs` | 判斷點到哪個部件 |
| `feedback-logic.mjs`、`feedback.mjs` | 控制器角度與燈號的計算；套用到 3D 模型 |
| `displays-logic.mjs`、`displays.mjs` | 每個顯示器的內容與重畫條件，PFD（含示範模式欄）、ND、MCDU，飛機移動時輪到哪一個重畫；畫布與貼圖 |
| `displays-ewd-logic.mjs`、`displays-sd-logic.mjs` | 引擎與警告顯示；系統顯示的選頁與外框 |
| `displays-sd-power-logic.mjs`、`displays-sd-engine-logic.mjs`、`displays-sd-aircraft-logic.mjs` | 系統顯示的各頁 |
| `displays-pen-logic.mjs` | 顯示畫面共用的顏色、筆畫字、儀表、活門與泵 |
| `screens-logic.mjs` | 小型顯示窗的登記表、重畫條件與點擊後的說明 |
| `screen-isis-logic.mjs`、`screen-clock-logic.mjs`、`screen-battery-logic.mjs`、`screen-unbuilt-logic.mjs` | 備用儀表；時鐘；電池電壓；尚未實作而只寫明「未實作」的窗 |
| `standby-logic.mjs` | 備用儀表初始化的規則 |
| `tablet-logic.mjs`、`tablet-kit-logic.mjs`、`tablet-rules-logic.mjs` | 平板的分頁登記表；版面與可點的範圍；開關與換頁的規則 |
| `tablet-phase-logic.mjs`、`tablet-marks-logic.mjs` | 現在是哪個飛行階段、那個階段看哪一頁；列前面的小圖示 |
| `tablet-flight-logic.mjs`、`tablet-checklist-logic.mjs`、`tablet-ground-logic.mjs`、`tablet-departure-logic.mjs`、`tablet-weather-logic.mjs`、`tablet-about-logic.mjs` | 平板的航班、檢查單、地勤、離場、天氣、關於六頁 |
| `flight-plan-logic.mjs` | 示範航班的計畫值：班號、起訖、人數、燃油與時間；全部是示意，模擬不讀它 |
| `weather-logic.mjs` | 松山報告的天氣；通播與平板的天氣頁都問它，自己只存露點與天氣現象的用詞 |
| `glass-logic.mjs`、`glass.mjs`、`viewer-screens.mjs` | 薄面的幾何、圖片排列與點擊位置；合成一次繪製的薄面；把小窗與平板放進座艙 |
| `panel-names-logic.mjs` | 主要顯示器與沒有功能的按鍵，點到時說什麼 |
| `materials-logic.mjs`、`materials.mjs` | 座艙材質的規則；套用到模型 |
| `glass-light-logic.mjs` | 顯示器、小窗、平板與燈號的玻璃和光：反光、斜看變暗、邊緣陰影、夜間調暗 |
| `sun-lid-logic.mjs` | 只給日光計算看的遮板，補上模型沒有封起來的地方 |
| `rain.mjs` | 雨：眼睛四周的雨絲、地上的水花、擋風玻璃的水珠；第一次下雨才做 |
| `glass-drops-logic.mjs` | 擋風玻璃上的水有多大（公釐）：雨滴攤開後的寬度、多寬會滑下、靜止水珠的圖；細水痕的尺寸 |
| `environment-logic.mjs`、`environment.mjs`、`environment-shaders.mjs`、`environment-shapes.mjs` | 太陽、天氣等計算；窗外場景；它的著色器；貼著地面圖與地平線圖的形狀 |
| `painted-lines-logic.mjs`、`painted-figures-logic.mjs`、`environment-ground.mjs` | 3 號停機坪的標線，做成形狀，走到哪裡看都清楚；地上的數字 0 到 9；畫停機位四周的地面圖與這些標線，乾濕、機內外各一種材質 |
| `rubber-logic.mjs`、`noise-logic.mjs` | 滑行道與引導線旁的胎痕：開啟時算出一張 2048×608 的小圖，地面圖與鋪面各讀一次，所以跨過交界也連續，交會處不會加倍變黑；產生圖片的程式和瀏覽器共用的雜訊 |
| `depth-steps.mjs` | 機場裡同一平面上的東西誰蓋住誰：圖、鋪面、標線、陸地、海面的深度順序（GLSL） |
| `sky-logic.mjs`、`sky.mjs`、`sky-shaders.mjs`、`sky-shapes.mjs` | 天空：每種天氣的雲量、雲種與雲底（通播的文字也由此而來）、哪個時刻用哪一組光、顏色表的混合、風；下載、替換與繪製；它的著色器；畫天空用的形狀 |
| `region-logic.mjs`、`ground-height-logic.mjs` | 經緯度、區域公尺與機場公尺之間的換算，地球曲率；某一點的地面高度，機場內只用公布的標高 |
| `draw-runs-logic.mjs`、`draw-runs.mjs` | 大型網格（機場、停放的飛機、國道、機坪）只畫鏡頭看得到的索引區段，並盡量併成一次繪製；鏡頭每次改變都重算 |
| `land-tiles-logic.mjs`、`land-pack-logic.mjs`、`land-code-logic.mjs` | 真實地面：要畫、要抓、可釋放哪些塊；讀取塊檔並拒絕損壞的檔案；高度與類別的壓縮 |
| `land-surface-logic.mjs`、`land-detail-logic.mjs` | 在背景執行：每塊的網格高度、簡化誤差、坡向與地表比例；近處的樹冠、屋頂、街道與路燈圖樣 |
| `land-mesh-logic.mjs` | 地面與海面的網格（含塊邊的裙邊）、各畫質的上限、可留在繪圖記憶體的塊數 |
| `land.mjs`、`land-shaders.mjs`、`stand-logic.mjs` | 繪製地面、海面與河面，管理它們的繪圖記憶體；著色器；停機位在區域座標中的位置與方向 |
| `land-store.mjs` | 經共用的下載取得地面塊檔，在背景解開後交出；不決定抓什麼，也不繪製。背景程式整頁只有一份，畫面重建時接著用；停止回應會自動換新的 |
| `traffic-logic.mjs` | 窗外行駛車輛的路線、尺寸與間距；需要機頭前的道路時可請它們停等 |
| `outside.mjs`、`outside-logic.mjs` | 機外場景的組合；機外鏡頭可到達的範圍 |
| `outside-solids-logic.mjs` | 滑行沿途機外鏡頭不能進入的建築與停著的飛機 |
| `outside-contact-logic.mjs`、`outside-contact.mjs` | 夜裡輪胎、輪擋、三角錐、樓梯腳、機腹與引擎下的軟影：位置與濃度；畫出來 |
| `outside-material.mjs`、`outside-shadow.mjs`、`environment-outside.mjs` | 機外物件共用的材質；即時陰影；飛機周圍的機坪與光線 |
| `outside-rivets-logic.mjs` | 本機蒙皮上的鉚釘排與沿氣流的細條紋：不讀貼圖，由每個像素算出來，只在最高畫質、離眼睛近時有；換到較低畫質時連程式都換掉。眼睛稍微移動時，畫面的跳動最多是沒有它們時的 1.10 倍；只有兩公尺外看機翼是 1.24，由維護者看過兩種畫面後選定。位置用部件收起時的，所以跟著襟翼與艙門走。哪一塊有哪一種由部件表裡的 `RIVETED` 編號，建置時寫進模型 |
| `outside-shine-logic.mjs`、`outside-shine.mjs` | 漆面與金屬映出四周：天空小圖的大小與多久重畫、漆與鍍鉻的數值；畫那張小圖，算反射光線落在地面哪裡 |
| `ground-grain-logic.mjs`、`ground-grain.mjs`、`ground-wet.mjs` | 用程式算出石粒與裂縫兩張小圖；水泥與柏油的顆粒、板塊深淺、接縫、修補、油漬與粗糙面的反光（`WORN_PICTURE`：下面已有烘焙的使用痕跡，自己就少加）；機外畫面裡濕地面的倒影 |
| `grass-logic.mjs`、`grass.mjs` | 用程式算出草葉與草叢的一張 256² 小圖（和鋪面的顆粒一起做成貼圖）；機場草地的顏色：枯綠斑塊、局部淡淡的割草痕跡、鋪面旁磨損的邊、近處的草葉。鋪面的邊坡與真實地面用同一個位置問同一個函式，除了位置、眼睛和磨損的邊沒有別的輸入（斑塊由位置算出，不看衛星圖），中間才沒有界線；`browser-land` 量兩側的顏色。草地自己每點讀兩次貼圖，160 m 外不讀，低畫質只留斑塊；真實地面在開闊的草地上省下樹影、近處圖樣與夜間市區燈光那幾次。大小級數由 `copyFor()` 自己挑，不靠各向異性過濾 |
| `download-logic.mjs`、`download.mjs`、`store.mjs` | 分段下載與重試的計算；有大小、雜湊與逾時檢查的下載；把收到的段落存在瀏覽器 |
| `state-save-logic.mjs`、`state-save.mjs`、`start-screen.mjs` | 存檔的內容、檢查與說明文字；何時讀寫；開場畫面：起點、「接著上次」與放棄前的詢問 |
| `begin-list-logic.mjs`、`begin-state-logic.mjs` | 飛行可以從哪裡開始與它的用詞；照規則把飛機做到那裡，選了冷艙以外的起點才下載 |
| `begin-choice.mjs`、`restart.mjs` | 選起點的那一排按鍵，並分小段把飛機準備好；駕駛艙裡的重新開始 |
| `haptics-logic.mjs`、`haptics.mjs` | 每種控制器震動多久、強度的選項；讓手機震動，整頁共用一份 |
| `once-per-press.mjs` | 按住、滑動或滾輪一直要動一個不能動的控制器時，每按一次只說一次原因、只震一次 |
| `settings-panel.mjs` | 「設定」頁的開關、震動強度與音量滑桿：顯示、改變、通知用到的模組並記住 |
| `procedures-logic.mjs` | 有哪些程序正在進行，會自己結束的才算：`[{id, text, left, share}]`；存檔說明、螢幕不關與「等到完成」共用這一份 |
| `awake-logic.mjs`、`awake.mjs` | 何時讓螢幕亮著；向瀏覽器要求與歸還 |
| `fullscreen.mjs` | 全螢幕按鈕；從主畫面圖示打開時不留手機的狀態列 |
| `layers-logic.mjs`、`layers.mjs` | 返回鍵與瀏覽紀錄的計算；接到瀏覽器與各層 |
| `code.mjs` | 每一批程式檔的清單；先下載、可重試，再匯入 |
| `library-hosts.mjs`、`three.mjs` | three.js 之中本站不散布的三個檔：兩個來源、雜湊、哪一個來源有回應；網頁裡 `three` 這個名稱的內容：本站的核心，繪圖程式到了再補上 |
| `cockpit-model.mjs`、`small-pictures.mjs` | 座艙模型的下載次序；先取小圖、之後換清晰圖的切法 |
| `ktx2-logic.mjs`、`model-pack-logic.mjs`、`textures.mjs` | 圖片檔與模型檔的結構；把壓縮的外形還原成一般 GLB；解碼、上傳與換成清晰圖片，也負責讀入 GLB |
| `viewer-backdrop.mjs` | 後牆外的深色外殼，補上艙門旁的縫，畫不畫窗外時看起來都一樣 |
| `graphics-watch.mjs` | 隨時知道繪圖環境在不在；比 3D 畫面活得久，重建途中再遺失也能恢復 |
| `gpu-only.mjs` | 上傳後放掉網頁自己那一份貼圖與頂點；不重傳就能改各向異性 |
| `picture-levels-logic.mjs`、`picture-levels.mjs` | 離開 60 秒後放掉那個地方的大級貼圖，回來時由瀏覽器儲存補回 |
| `outlook-logic.mjs`、`ambient-logic.mjs` | 窗戶在不在畫面裡、窗外某處看不看得到；雲、車流、閃燈有沒有動到看得出來 |
| `progress-logic.mjs`、`loading.mjs` | 每一部分的進度、失敗原因與文字；載入畫面、狀態列與診斷清單 |
| `aircraft-parts.mjs`、`aircraft-fit.mjs`、`aircraft-names.mjs`、`aircraft-lamps.mjs` | 機外活動部件表；把上游模型移到公布的尺寸；固定部件的名稱與說明；燈具表 |
| `access-logic.mjs`、`access-parts.mjs`、`service-parts.mjs` | 在地面用手打開的蓋子：誰能開、現在開到哪裡；引擎罩、滑油小門、RAT、排氣活門與攻角葉片；雷達罩、APU 艙門與地勤服務蓋 |
| `aircraft-moves-logic.mjs`、`aircraft-gear.mjs`、`aircraft-linkage-logic.mjs` | 每個動作的行程、來源與輸入 `state.airframe`；起落架與艙門；撐桿、連桿與致動器的幾何 |
| `haze-logic.mjs`、`haze.mjs` | APU 與引擎後方的熱空氣：溫度、長度、被風吹的方向、彎折多少；繪製熱浪 |
| `aircraft-logic.mjs`、`aircraft.mjs`、`aircraft-lights.mjs` | 活動部件的動作計算；繪製飛機；燈具的亮度、標誌燈與機翼燈的照明 |
| `aircraft-stars-logic.mjs` | 飛機每一盞燈的位置、照向哪裡、星芒多強；星芒與照明都讀這一份 |
| `lamp-stars-logic.mjs`、`lamp-stars.mjs` | 星芒的大小與亮度：方向、距離、天色、霧；全部燈的星芒合成一次繪製 |
| `lamp-sight-logic.mjs`、`lamp-sight-data.mjs` | 從眼睛看不看得到某盞燈（0–1）；由模型算出的遮擋表，產生檔，不手改 |
| `cabin-windows-logic.mjs`、`cabin-windows.mjs` | 哪些窗拉下遮陽板、客艙剖面的尺寸；從窗外看到的客艙，畫在玻璃上的著色器 |
| `aircraft-equipment.mjs` | 蓋子裡的設備：打開蓋子或走近時才下載 `equipment.glb`，失敗可以重試；網站在途中更新時改為請人按「套用」 |
| `cockpit-glass-logic.mjs`、`cockpit-glass.mjs` | 從機外看的駕駛艙玻璃：六片的輪廓、後面簡化座艙的尺寸、艙內哪些燈亮著；畫在玻璃上的著色器 |
| `environment-mirror.mjs` | 光亮的東西映出的四周：這個時刻的天空、雲、天際線與燈火，讀場景已有的圖片 |
| `ground-services.mjs`、`ground-logic.mjs`、`ground-layout.mjs` | 地勤服務表；服務流程的規則；車輛位置與危險區 |
| `ground-time-logic.mjs` | 一次地勤的時間：什麼時候在路上、是否佔路、還要多久；作業時間依數量計算 |
| `load-logic.mjs` | 要上機的數量（旅客、行李、餐車、加油）：上下限、已上機多少、每一件的秒數，以及機身與載重的公斤數 |
| `loadsheet-logic.mjs` | 最後載重表：什麼時候送來、抄下那一刻實際上機的人與行李和油箱裡的油、載重變了就作廢、機長接受或當作用無線電收到、看過了沒有 |
| `briefing-logic.mjs`、`tablet-briefing-logic.mjs` | 起飛簡報：什麼時候值得提、看過了沒有；平板上三頁的內容，只寫現在是真的、或註明是計畫的（`expectedTakeoff()`），而且是這個網站做得到的 |
| `tablet-offer.mjs` | 平板上有東西可以看時的一個小按鈕（最後載重表、起飛簡報）：一次一件，帶到平板，看過就讓位給繞機檢查；和繞機檢查一起下載 |
| `turnaround-logic.mjs` | 整個上機作業：還有誰沒叫、還在等誰、各做到幾分之幾；引導、平板與離場共用 |
| `boarding-logic.mjs`、`passenger-logic.mjs`、`passenger-body.mjs`、`passengers.mjs` | 旅客一批一批下車的時刻；登機的旅客與接駁車：每位在哪裡、什麼姿勢、穿什麼（純規則）；低多邊形外形（純數字）；一次繪製畫出全部旅客 |
| `marshaller-logic.mjs`、`person-pose-logic.mjs` | 地面指揮員的位置與手勢；人員共用的姿勢表、走路與上樓梯的步伐。座艙也用到，所以自成模組 |
| `wand-lamps-logic.mjs` | 從座位上看到的指揮棒：只有光，和機場的點燈一起畫 |
| `ground-crew-logic.mjs`、`ground-path-logic.mjs`、`ground-shown-logic.mjs` | 人員的位置與姿勢；行進路線；兩次狀態更新之間的補間 |
| `duty-logic.mjs`、`ground-duties-logic.mjs`、`bag-work-logic.mjs` | 班表怎麼寫、怎麼演；每個人的班表，一秒一秒寫下來；行李由誰、在哪一秒搬上輸送帶 |
| `ground-tools-logic.mjs`、`ground-tools.mjs`、`ground-assemble.mjs` | 輪擋、梯子、餐車、油管與行李車的簾子現在在哪裡；把它們畫出來；把全部車輛與工具組成一個外形 |
| `ground-lamps-logic.mjs`、`ground-glow.mjs` | 每輛車哪些燈亮著、照到哪一塊地面；晚上照在地面上的光 |
| `ground-ease-logic.mjs` | 中途請回時，車輛慢慢放下、人走回去，不瞬間跳位 |
| `ground.mjs`、`ground-vehicles.mjs`、`ground-people.mjs`、`ground-lines.mjs`、`ground-cables.mjs`、`ground-pick.mjs` | 繪製地勤；車輛；人員；管線與地面陰影；管線走向；點選 |
| `ground-stars.mjs` | 指揮棒（沿棒身一排，連成一條光）、車頂警示燈與車頭燈的位置，交給星芒 |
| `ground-panel-logic.mjs`、`ground-panel.mjs` | 地勤面板的文字；面板按鈕 |
| `audio.mjs`、`audio-samples.mjs`、`audio-items.mjs` | 播放音效；哪個控制器、哪個狀態用哪種聲音；每一種聲音現在與之前的做法，全在一張表 |
| `audio-moving-logic.mjs` | 飛機動起來之後多出來的聲音：風扇葉片與哨聲、尾管噴氣、推力的低音與吼聲、風扇葉尖的鋸齒聲、輪胎、風各有多大聲、多高，只看實際的 N1、地速與空速 |
| `mix-logic.mjs`、`audio-mixer.mjs` | 混音的規則與數字：限幅、背景的低音、講話時讓開多少、換地方與換視角的交替、機身悶音與遮擋、距離與方向；依規則接出 Web Audio 節點 |
| `loudness-logic.mjs` | 算出背景有多大聲（LUFS，連同加厚的低音）：每種聲音準備好時量一次，之後只做加法 |
| `audio-prepare.mjs`、`audio-texture.mjs` | 逐一、分段準備聲音並記下耗時；把短錄音重新排列成長迴圈 |
| `audio-beds.mjs`、`audio-synth.mjs` | 合成音：引擎、起飛的嗡鳴、吼聲與鋸齒聲、氣流、電源車、雨、APU、襟翼馬達、鐘聲、國道；風 |
| `speech-logic.mjs`、`speech-player.mjs`、`subtitle.mjs` | 回覆前要等多久；依序播放語音、字幕與等待，全頁只有一個；字幕框 |
| `sounds.mjs` | 啟動一切會發出聲音的東西：飛機音效、塔台示範、隨機對話；失敗時的重試與塔台清單 |
| `atc.mjs` | 塔台示範的腳本 |
| `radio.mjs` | 「塔台」那一批程式的入口：示範通話與流程中的塔台，共用一個播放器 |
| `checklist-read-logic.mjs` | 副機長念的三張檢查單：念到哪一項、以實際狀態判定、哪一項不符、交給副機長 |
| `cabin-door-logic.mjs` | 登機結束的順序：座艙長問、機長（使用者）同意、關門、登機梯才離開；說話的時間記在「淨空」那一次作業的進度裡 |
| `crew-calls.mjs`、`crew-talk-logic.mjs` | 機長、副機長、座艙長、耳機員說的話（示意，英文語音、中文字幕）；什麼時候該說哪一句 |
| `tower-calls.mjs`、`tower-logic.mjs`、`tower.mjs` | 流程中的塔台許可（示意）：自撰的標準用語；什麼時候該說哪一段；交給播放器 |
| `chatter-logic.mjs`、`chatter.mjs` | 隨機對話與機組廣播：何時可以來、選哪一段、何時要停；選項、說明卡與播放 |
| `chatter-scripts.mjs`、`chatter-radio.mjs`、`chatter-cabin.mjs` | 角色、標示與全部段落；報導引述的真實通話；自撰的機組廣播 |
| `airport-logic.mjs`、`aircraft-size-logic.mjs`、`tow-route-logic.mjs` | 松山的位置表；飛機尺寸與轉彎半徑；後推與滑行的路線、速度上限 |
| `cabin-report-logic.mjs` | 滑行中座艙長報告客艙準備好、機長回應；沒有報告就不請求進跑道；存檔不留，重開再報告一次 |
| `handover-logic.mjs` | 什麼時候換到下一個管制席位：快到等待點時換塔台，離地 1,000 呎換近場台；不念頻率 |
| `start-talk-logic.mjs` | 推出時每具引擎啟動前的問答：機長問、耳機員看引擎後回答；不等就啟動時的提醒；存檔不留，重開再問一次 |
| `tug-crew-leaves-logic.mjs` | 飛機滑走之後的耳機員與兩位翼尖人員：看著它走遠、走回停機位、看不見了就離開；只依飛機走過的距離 |
| `tug-drive-logic.mjs`、`tug-logic.mjs`、`tug-crew-logic.mjs` | 航機拖車與拖桿的尺寸、互相牽引的規則、每一段路；每個機位一份計畫 `tugPlan(機位)`，依階段、秒數與已走的距離算出兩者的位置；耳機員與兩位翼尖人員的走位（網頁尚未使用） |
| `pavement-logic.mjs` | 跑道、滑行道 W、CC、N1、3 號停機坪與航廈前混凝土（範圍為示意）的鋪面：外形、標線、燈位、四周的斜坡。`layoutPavement()` 是我們的飛機能走的範圍，用手滑行的規則也只到這裡；`drawnGround()` 是畫出來的範圍，多了下一列的混凝土。`BAKED_GROUND` 圓內由烘焙的地面圖負責 |
| `pavement-outlines-logic.mjs` | 我們的飛機用不到、但車道在上面的混凝土：2 號停機坪、3 號停機坪以東，以及其中的兩塊草地與燈桿腳。烘焙的圖也讀同一份航圖外形 |
| `airport-fence-logic.mjs` | 圍籬的線，以及圍籬內的草地到哪裡為止：每 50 m 一對上下限，在圍籬前 14 m 內淡出；28 跑道頭旁的淺色地面不是草地。著色器與測試用同一組數字 |
| `pavement-place-logic.mjs`、`pavement.mjs` | 把鋪面和滑行道的藍色邊燈、綠色中線燈放進場景；畫鋪面與標線（飛機可以離開時才下載，燈則一直都用） |
| `airport-lamps.mjs` | 把機場的燈畫成光點，以及濕地面上的倒影 |
| `road-lamps-logic.mjs`、`road-lamps.mjs` | 國道上的車燈與場內車輛的頭尾燈：車在哪裡、朝哪邊、多亮；一次畫完，迎面是白、背面是紅。車流為示意。它們照在地面與物體上的光是 `CAR_LIGHT`，和高桿燈的光放在一起 |
| `ship-light-logic.mjs` | 飛機自己的燈照到的所有東西：每盞燈的位置、方向、光束寬度與強度，一段所有著色器共用的 GLSL（`shipLight()`），以及同樣算法的 JS 版 |
| `depart-switch-logic.mjs`、`viewer-pose.mjs`、`sun-turn-logic.mjs` | 開發用開關 `?depart`；由飛機姿態決定畫窗外的鏡頭、窗外看得到什麼、陽光從哪裡照進座艙；轉彎時座艙裡的光怎麼從一張陰影圖換到下一張 |
| `depart.mjs`、`depart-script-logic.mjs` | 開發用面板：把飛機放到路線上任何一處，或跑完整個離場；照著要求操作的模擬使用者（只有加 `?depart` 時才下載） |
| `motion-logic.mjs`、`departure-logic.mjs`、`departure-needs-logic.mjs`、`departure-texts.mjs` | 飛機實際的位置與動作；從停機位到起飛的階段表；每個階段還缺什麼、按哪個開關解決；這些階段給使用者看的文字 |
| `ground-tug.mjs`、`tug-people-logic.mjs` | 機外畫面裡的後推：拖車、三個人、影子與耳機線怎麼平順地跟著離場狀態；這三個人是誰、怎麼走過來、身體做什麼 |
| `tug.mjs`、`tug-model.mjs` | 畫航機拖車與拖桿；它們的外形，全部在網頁裡用程式做出來，沒有下載檔。需要時才下載 |
| `waiting.mjs` | 引導只剩等待時可以做的事：什麼時候提出來（還要等 60 秒以上）、下載「繞機」那一部分（繞機檢查與載重表的小按鈕）、「機外」面板裡的按鈕、上次走到哪一站（隨飛行一起存）。沒有一件是非做不可的 |
| `walk.mjs`、`walk-logic.mjs`、`walk-views.mjs` | 繞機檢查：卡片與按鈕；每一站看什麼、現在實際怎麼樣；十二站的鏡頭。直拿手機時，畫面會往上移，橫拿時往左移，讓那一站看的東西不被卡片蓋住（`liftFor()`、`asideFor()`）。前兩個需要時才下載，版面在 `public/walk.css` |
| `departure-lead.mjs` | 離場列的「帶我去」：帶到缺的開關、按完後回到原本的視角（使用者接著做別的事就不回），開關被離場列蓋住時把畫面移開 |
| `departure.mjs` | 網頁上的離場：把移動交給網頁的時鐘、哪些控制器現在不能動、需要時才下載「離場」那一部分 |
| `departure-bar.mjs`、`departure-view-logic.mjs` | 離場列（在引導列的位置）；它寫什麼、有哪些按鈕、哪些收在「⋯」裡。手機的工具收起時變小，但缺什麼與「示範程式操作」一直看得到。需要時才下載 |
| `departure-time-logic.mjs`、`reservation-logic.mjs`、`departure-save-logic.mjs` | 倍率限制與進行中的程序；飛機預先占用的地面；由保存的飛行恢復位置與階段 |
| `taxi-ground-logic.mjs`、`taxi-line-logic.mjs` | 手動滑行時哪裡是鋪面、什麼不能碰、有沒有越過等待線；離黃線多遠、下一個轉彎在哪裡 |
| `taxi-hand-logic.mjs`、`taxi-join-logic.mjs` | 手動滑行時飛機怎麼動、什麼會讓它停下；示範程式怎麼開回黃線，接不回去的原因。兩者都由移動的模組呼叫 |
| `taxi-control-logic.mjs`、`taxi-view-logic.mjs`、`taxi-texts.mjs` | 使用者與示範程式怎麼互換；離場列寫什麼；文字 |
| `taxi-panel.mjs`、`taxi-map.mjs` | 操縱板、煞車鍵與鍵盤；小地圖（自己的 2D 畫布，每秒最多 10 次）。樣式在 `public/taxi.css`。需要時才下載 |
| `clock-logic.mjs`、`time-logic.mjs`、`alerts-logic.mjs`、`runner.mjs` | 固定步長的時鐘；使用者選的倍率、限制與「等到完成」；需要立刻注意的狀況；唯一讓時間前進的模組 |
| `flight-logic.mjs`、`air-logic.mjs`、`engine-power-logic.mjs`、`takeoff-speeds-logic.mjs`、`takeoff-program-logic.mjs` | 起飛的受力；大氣；慢車以上的引擎；重量與速度；示範如何操作與喊話 |
| `airframe-logic.mjs`、`scene-frame-logic.mjs`、`pose-logic.mjs`、`flight-data-logic.mjs` | 由飛機的動作寫出機外活動部件的數值；跑道座標在場景中的位置；飛機姿態的矩陣與跟隨座標；儀表可顯示的數值與示範模式名稱 |

## 新增一個控制器

1. 在 `public/assets/a320/cockpit-manifest.json` 找到模型部件名稱，它就是 `id`。
2. 控制器需要新的狀態時，先在 `sim.mjs` 的 `initialState()` 加欄位並註明單位。
3. 在合適的 `controls-*.mjs` 加一筆資料：

   | 欄位 | 說明 |
   | --- | --- |
   | `id`、`label` | 模型部件名稱；顯示名稱（不可重複） |
   | `help` | 一句繁體中文說明，以句號結尾 |
   | `views` | 看得到它的視角，最適合的放第一個 |
   | `operate(state, direction)` | 呼叫系統規則，回傳給使用者看的句子 |
   | `sound` | `audio-samples.mjs` 的 `SAMPLES` 名稱；選檔旋鈕與亮度旋鈕的聲音依 `motion.kind` 決定，見 `clickFor()` |
   | `motion` | 按鍵用 `controls-kit.mjs` 的 `overheadButton()` 或 `glareshieldButton()`，選擇目標值的旋鈕用 `encoder()`，推不動的手柄用 `immovable()`；有段位的控制器由下面的 `multiPosition()` 產生 |
   | `group`、`panelLabel` | 手機面板的分頁和短名稱；省略 `group` 就只能在 3D 操作 |
   | `place` | `[列, 欄]`，控制器在分頁底板上的格子，共三欄。登記表的順序和駕駛艙的左右次序不同時才需要；同一分頁要嘛全部寫，要嘛全部不寫 |
   | `legend(state)`、`stateText(state)` | 按鍵的燈號（只有按鍵有燈）；白話狀態 |
   | `lamps` | `{燈號部件: state => 是否亮起}` |
   | `active(state)`、`releasedBySystem(state)` | 按鍵是否按入；是否由系統自動彈出 |
   | `positions`、`position(state)`、`select(state, index)` | 有固定段位的控制器，包括只有開和關的。用 `multiPosition()` 或 `twoPosition()` 產生，並寫明 `kind`（種類）與 `stops`（每個位置在 3D 模型中的角度） |
   | `grip` | 有這一欄的控制器在 3D 裡點一下只會選取，之後再滑動或用操作列調整；沒有的點一下就動作。`multiPosition()` 在三段以上自動產生，例如 ADIRS 與 X BLEED；兩段的點一下就切換，要先選取就寫 `selectFirst: true`，目前只有 ENG MASTER。亮度旋鈕的段位太多，改用 `steppedValue()` 顯示數值。格式見 `grip-logic.mjs`。只有 `motion.kind` 是 `switch` 或 `lever` 的沿著自己的方向滑，其餘都當旋鈕轉 |
   | `target`、`step`、`stepper` | 只用於選擇目標值的旋鈕 |
   | `parts` | 名稱不是「`id` 加短字尾」、但屬於它的部件 |
   | `unavailable` | 功能尚未實作；`help` 和訊息都必須寫明「尚未實作」 |
   | `awaitsModel` | 模型尚未重建，見下方說明 |

4. 規則寫在對應的 `*-logic.mjs`，不要寫在表裡。
5. 重建模型，讓這個部件可以活動：`node scripts/rebuild-models.mjs cockpit hashes`（見「重建素材」）。重建之前先標 `awaitsModel: true`；重建後 `verify-assets.sh` 會要求移除它。
6. 執行測試。`tests/controls.test.mjs` 會檢查每一筆資料，`tests/browser-controls.mjs` 會在瀏覽器裡真的點它。**不需要**修改 `index.html`、`feedback.mjs`、`audio.mjs` 或測試清單。

### 種類決定外形

手機面板畫成什麼，只看登記表的 `motion.kind`；不要在 `control-panel.mjs` 或 `styles.css` 為單一控制器寫例外。

| `kind` | 真機上是什麼 | 面板畫成 |
| --- | --- | --- |
| `button` | 按鍵 | 方形按鍵與燈號；沒亮就是黑的。可用（綠）與注意（琥珀）亮在上半，OFF 與 ON 亮在下半。`overheadButton({cover: true})` 表示真機有護蓋，畫成掀開的框 |
| `knob` | 有固定位置的旋鈕 | 圓旋鈕，指標轉到 3D 模型的角度，位置名稱在周圍 |
| `handle` | 轉動的拉柄（停機煞車） | 同上，換成拉柄的外形 |
| `dimmer` | 亮度旋鈕，有兩個止點 | 旋鈕、百分比、− 與 + |
| `encoder` | 可以一直轉、只選擇目標值的旋鈕 | 數字窗、旋鈕、− 與 + |
| `switch` | 兩段或三段的撥動開關 | 小撥桿，名稱在每個位置旁 |
| `lever` | 沿著槽移動的手柄 | 直槽與手柄，名稱在每個位置旁 |

- 位置的次序是固定的：旋鈕與拉柄依**順時針**列出，撥動開關與手柄由**前到後**列出。頂板的後方在上，操縱台的前方在上，面板才會和真機同方向。
- 按住控制器拖動就是操作它：旋鈕往右或往上是增加，手柄跟著手指。放開時落在最近的位置。
- 點名稱直接到那個位置；點旋鈕或撥桿本身是下一個位置，到底就往回。
- 每個可點的元件都帶 `data-control`，名稱另有 `data-position`。要選到控制器本身，用 `[data-control="…"]:not([data-position])`，瀏覽器測試用 `browser-kit.mjs` 的 `controlIn()`。
- `tests/panel-shapes.test.mjs` 拿登記表和出貨的 3D 模型核對種類、方向與次序；新的 `kind` 必須同時有外形、觸覺回饋與說明。

`cockpit.opt.json` 裡轉軸的順序就是登記表的順序，調整順序也需要重建模型。

## 手指在 3D 畫面上做什麼

規則只有三條，由 `gesture-logic.mjs` 保證，新功能不要另外監聽畫布：

1. 按鈕與兩段開關放開時才動作；移動超過 10 px 就改成看四周。
2. 有 `grip` 的控制器先選取，再從藍圈內滑動。
3. 其他拖曳一律是看四周，按多久再拖都一樣。畫面還在動時按下的手指不會操作任何東西。

瀏覽器在手指離開後還會送出一次 `click`，送給當時在手指下的東西。`pointer.mjs` 取消了畫布上的這一次點擊，否則剛出現的操作列會被同一下按到。

點到不是控制器的部件時，`pointer.mjs` 先問 `on.part(name, x, y)`。由 `viewer.mjs` 的 `touchPart()` 回答：點在平板上回傳 `true`，表示平板自己處理了，連點兩下就算兩次，也不會標示、收起操作列或回正；其他部件回傳要說的話（例如小顯示窗的讀數），沒有就回傳空字串，之後和點空白處一樣。

畫面會為了控制器自己轉頭，只轉不縮放，由 `aim-logic.mjs` 的 `clear()` 計算：選取時與手機轉向後，藍圈和手柄的整段行程要在畫面內，也不被操作列、引導列與面板擋住（`keepClear()`，會蓋住畫面的東西由 `app.mjs` 的 `uncover()` 給）；從平板的檢查單過去時，目標要在面板旁邊露出來（`bringIn()`）。直拿的手機看不到那麼寬，少了這一步，部件會在畫面外。引導的「帶我去」由下面的 `guide-mark.mjs` 決定畫面。

時間與距離的常數寫在 `gesture-logic.mjs`、`grip-logic.mjs`、`aim-logic.mjs`、`grip-panel.mjs` 和 `markers.mjs` 開頭。它們是設計判斷，還沒有真機資料，試用後在那裡調整。藍圈與標示平常不繪製，顯示時多一次繪製。

### 介面的外觀

全部由 `styles.css` 開頭的變數組成，圖形是自繪的 CSS 與小型 SVG（漸層與共用圖示放在 `index.html` 開頭），沒有圖檔。光一律從上方來。

| 材質 | 變數 | 用在哪裡 |
| --- | --- | --- |
| 漆面 | `--plate`、`--plate-hi` | 飛機的面板。只有真機上的控制器可以放在上面；四角的螺絲也只屬於它。另外只用在目前打開的分頁與引導裡的控制器名稱 |
| 黑玻璃 | `--glass` | 會顯示數值或亮燈的地方：按鍵、FCU 數字窗、上方的狀態列 |
| 機殼 | `--night`、`--sheet`、`--cap` | 模擬器自己的介面：功能列、設定、引導、提示 |

- 顏色只有一個意思：`--act` 是下一步該做的事（引導、主要按鈕、可以執行的動作），`--engraved` 是名稱與選定的項目，`--green` 是正常或完成，`--amber` 是注意。琥珀色不得當裝飾，否則會和 FAULT 混淆。燈號另有 `--blue`；FCU 數字窗的 `--readout` 是飛機的顏色，只出現在玻璃窗裡。
- 顏色都不飽和，也沒有光暈：亮的東西比周圍亮，不會糊開（`tests/style.test.mjs` 會檢查）。「帶我去」白天是淺色鍵，夜間換成暗底淺邊（`--act-hi`、`--act-deep`、`--ink`、`--act-edge`），才不會變成全畫面最亮的一塊。選定的項目用 `--on-hi`、`--on`，夜間也會變暗。
- 立體感只用三組陰影：`--raised`（凸起、可以按）、`--sunk`（凹下的溝槽，也是按下的樣子）、`--slab`（浮在 3D 畫面上、可以操作）。只供閱讀的提示、字幕與下載狀態是平的，沒有上緣的亮線。圓角依用途分四種：玻璃 `--r-glass`、鍵帽 `--r-cap`、引導與操作列 `--r-box`、面板 `--r-sheet`。新按鈕把選擇器加進「the parts that everything is made of」那幾條規則即可，不要另寫底色。
- 字級只用 `--t-*`；數字一律等寬，跳動時不會左右移動。
- 夜間由 `setTime()` 設定 `data-light="night"`，只換變數；時間界線是 `guide.mjs` 的 `isDark()`，測試確認它和窗外的日夜一致。
- `tests/style.test.mjs` 計算日夜兩組顏色的對比，文字至少 4.5 比 1。新增底色或文字顏色時，把組合加進表裡。
- 動畫只動 `transform` 與 `opacity`，而且只回應操作；引導的框對每一步只靠近一次（0.5 秒，`approach`），之後靜止。系統要求減少動態效果時全部關閉。3D 畫面上方不得使用 `backdrop-filter`。
- 貼在或浮在 3D 畫面上方的元件（`position` 為 `sticky`、`absolute` 或 `fixed`），底色只能用略透明的 `--sheet-bg` 或 `--dock-bg`，不能用整片不透明的顏色。否則 Chromium 會省掉被蓋住的那塊畫布，而且上下算反，畫面上別處會出現一條黑帶。`tests/style.test.mjs` 檢查樣式，`browser-touch.mjs` 的 `low` 檢查整頁截圖；只截一小塊看不到這個錯。

### 手機的版面

手機（直向，或高度 520 px 以下）怎麼排，全部在 `public/phone.css`，放在 `styles.css` 與 `taxi.css` 之後。規則寫在檔案開頭，`tests/phone-rules.mjs` 在真的網頁上量，`browser-touch.mjs` 的 `rules` 與 `browser-depart.mjs` 的 `hand` 會用它：

- 同一時間只有一個主要按鈕；同一件事不放兩個按鈕；同時只開一層（面板、倒數清單、「⋯」、選取的控制器、部位說明卡）。
- 中間留給飛機。橫向時字與按鈕在左、右手拿的在右；直向時從中間往下。沒開面板時，中間最多蓋住一成。
- 手機的主功能列固定六個：看機外、視角、系統、地勤、塔台、更多。橫拿時「看機外／回座艙」單獨在左上角（手動滑行時在地圖右邊），狀態列與訊息從它右邊開始；右邊那一排就放得下塔台（使用者 2026-12-26）。其他在「更多」；`data-press` 的按鈕替原本那一個按（`ui.mjs` 的 `bindCopies()`）。
- 常按的至少 57 px（約 9 公厘），和別的東西相隔 8 px；面板裡至少 44 px。例外與理由列在 `phone-rules.mjs` 的 `SMALLER`。
- 字至少 14 px，只有刻在硬體上的名稱是 12 px；對比至少 4.5，而且後面一定有底。
- 工具收起時，還在的按鈕不移動。

### 手指按在哪裡，就由誰動

- 從控制器開始的手指只動那個控制器，頁面不捲動（`styles.css` 對 `.control button` 設 `touch-action: none`）；從旁邊開始才捲動。告示燈按鍵不能滑，所以從它開始也可以捲動。
- 滑動時由 `panel-slide.mjs` 對 `touchmove` 呼叫 `preventDefault()`。少了它，瀏覽器會在放開後滑行，緊接著的那一下點擊就不見了。
- 橫向滑桿（時間、音量）只聽左右方向：上下滑過它會捲動頁面，數值不變，也不會先跳一下再跳回來。點一下會直接設到那裡。
- `.deck` 設 `touch-action: pan-x pan-y`，兩指不會放大整個網頁。入口與說明頁不在其中，仍可放大閱讀。

### 面板不捲動

「系統」的每個分頁都要在 360×640 到 915×412 的螢幕上完整顯示，也包括瀏覽器留著網址列的時候（橫向 780×304；高度不到 322 px 時，分頁鈕與「下一片」縮成 36 px 高，收合鈕 38 px）。面板和底板一樣高，不留空的漆面；直向時分頁鈕在底板下方，換分頁時不會跟著高度移動。放不下時，`panel-pages-logic.mjs` 依 `place` 的列把控制器分到左右並排的底板，同一列不會拆開；高度夠的螢幕全部一起顯示。其他頁面太長時，用 `index.html` 的 `data-part` 分成幾部分；還是放不下的，底部會出現「往下還有」。頁面、分頁、底板與捲動位置都會記住。`tests/browser-touch.mjs` 的 `fit` 會逐頁量測。

### 逐步引導

- 引導從上機走到可以後推，引擎在後推時由離場列帶著啟動。上機作業的規則在 `turnaround-logic.mjs`：`toCall()` 是還沒叫的，`atWork()` 是還在做的（最慢的在前）。請回過的不再問；引擎轉著時不叫人。旅客最後叫：`boardingAfter()` 要等油加完、登機梯靠妥，`asksToBoard()` 才讓座艙長開口。同時加油與登機可以，由 `ground-services.mjs` 的 `note()` 加一句提醒。油還沒加完（`fuelToCome()`）不問 APU，標示排在淨空之後，防撞燈不在引導裡（`confirmPush` 才要求），順序仍以 `lights-order-logic.mjs` 為準。
- 不跟引導也走得通：什麼都不叫也能後推，只有旅客正在上機時要等他們（`departure-logic.mjs` 的 `boarding`）。地勤在等一扇門打開時，那扇門不能關，否則會永遠等下去。
- 數量只寫在 `load-logic.mjs` 的 `LOADS`（預設、上下限、每一個幾公斤）與 `TASKS`（每一個幾秒）。作業時間、起飛重量與起飛速度都從這裡算，不另外寫一份。餐車的重量不計，畫面上有標示。
- `s.load.wanted` 是預定，`aboard` 是這次在停機位真的上來的，面板兩個都寫；`ended` 是這一項做完或被請走，引導不再問；`again` 是地勤還在離開時又多選了，等它走了再問一次。每次呼叫只送差額。
- 步驟表在 `guide.mjs`。`text` 說要做什麼，`why` 是一句給初學者的理由，`short` 用在步驟清單；`wait` 是正在等什麼，`share` 是等待的進度（0 到 1），狀態裡沒有這個數字就回傳 `null`，不要估計。
- 手機上（直向，或高度 520 px 以下）工具用完 5 秒、或手指回到 3D 畫面 1.5 秒後收起（`tools-rest.mjs`，`.is-resting`）：主功能列不見，字幕變窄、半透明。引導列縮成「3/19 引導」的小標籤，不留「帶我去」：使用者 12/25 說一直擺著像在催人按。做完一步時短暫寫看哪裡，再縮回去。有倒數時兩者是同一張卡：小標籤寫「登機梯 1:51｜引導 7/19」（`#waitStep`），點一下，清單、倍率與這一步一起展開。留兩個按鈕，位置都和展開時相同：「看機外／回座艙」（「設定」的「操作」可以不留）與叫回工具的鈕。開著面板、選時間倍率、看平板或用鍵盤操作時不收。工具收放時畫面不移動：沒開面板時，畫面的中央就是整個螢幕的中央（`createSheet` 的 `isWhole`）。「設定」的「操作」可以關掉。瀏覽器測試預設關掉，由 `browser-touch.mjs` 的 `rest` 檢查。
- `needs` 是這一步真正需要的前提。前面的步驟在等時，`nextStep()` 挑第一個前提已滿足、自己不用等的步驟；沒有寫 `needs` 的步驟要等前面全部做完。現在等旅客與裝載時，先請使用者開燃油泵、設 FCU 高度，油加完再開 APU。
- 已經在問的那一步不會中途換掉：網頁把它的編號交給 `nextStep(s, keep)`，做得到就留著，即使前面的步驟剛好可以做了。
- 啟動引擎之前，飛機先改用自己的電力、關掉 EXT PWR，再請地勤拔掉電源線；不必等線拔完。引擎啟動中，平板檢查單和引導一樣不指向 ENG MASTER（`engine-help-logic.mjs` 的 `startStep()`），因為再按一次會關掉啟動。
- 步調由 `coach.mjs` 決定，一步有四段：要按什麼 → 按完先請使用者看一個地方（`look`，`LOOK_MS` 4 秒，示意；按「跳到下一個」會提早結束並帶過去）→ 只剩等待時引導列收起，只留小倒數 → 好了，小倒數轉綠寫「跳到下一個」，按了才出現下一步並帶過去。兩個「跳到下一個」都走 `app.mjs` 的 `goToStep()`，和「帶我去」相同；停頓自己過完時不動。前兩段之間使用者先按了別的，就直接往下走。同一步要按好幾個鈕（`many`，例如燃油泵）時中間不停。
- 畫面不自己轉到下一個控制器。下一個在同一個畫面裡看得清楚就直接畫框；看不到就留在原處，由使用者按「帶我去」。只有手機轉向後會重新對準。
- 有東西要按的時候，引導列留在畫面上，不論開著哪個面板。`--coach` 與 `--sheet-now` 是引導列與面板目前的高度，其他提示與載入文字用它們讓開。
- 任何文字都不得疊在別的文字上。引導列打開時，`toast()` 的訊息顯示在引導列裡（`#coachSaid`），不另外浮在畫面上；訊息和引導列正在說的一樣時不重複顯示。控制器的名稱由 `answerOf()` 加在訊息前面，訊息自己有寫就不加。載入狀態與字幕在同一個欄位 `.above`，由上往下排，不必互相量位置。矮螢幕開著面板又有字幕時，引導列只剩一行，字幕省略英文。`tests/browser-touch.mjs` 的 `stack` 會檢查。
- 手機上點飛機部位的說明卡不蓋住那個部位：直向時排在畫面下方，離場列縮短，訊息排在倒數旁邊（高度 700 px 以下，倒數先收起，訊息在卡片上方）；橫向時放在右邊。「開啟」鈕維持整條寬、44 px 高。`tests/browser-outside.mjs` 在離場列打開時檢查引擎沒有被蓋住。
- 只有真的完成那一步才會打勾（`achieved()`）。按了別的東西，引導列不變。
- 「帶我去」：面板開著時切到對應的分頁並把控制器捲進畫面；關著時到控制器的正前方，在它周圍畫框。`squareView()` 把那個視角的眼睛左右平移到控制器的正對面（離中線不到 30 公分，在兩張座椅之間），所以控制器在畫面正中央，面板也是正的；從旁邊斜看頭頂的面板，整塊會歪。這是另一個固定的位置，到了以後一樣只能轉頭。只有被介面蓋住時才偏離中央。最近的鄰居不到 44 px 時再拉近到約 56 px，框也不會碰到鄰居；和手指點出來的拉近一樣有「退回」，連點兩下也會回去。手指還在畫面上或有控制器選取著時（`viewer.inHand`）先等，不搶畫面，也不收走操作列。
- 在 3D 座艙裡操作的人，「帶我去」為他打開「地勤」後，下一步會收起面板、回到 3D 座艙（`app.mjs` 的 `lent`）。自己打開面板的人留在面板。
- 高度 700 px 以下的直向螢幕開著面板時，上方只剩約一個框的高度，所以「退回」先收起，關掉面板後再出現。
- 淺藍色的框只有四個角，中間留空，不遮住控制器和它的名稱。它是一般的 HTML 元素，由畫面現在的姿態（`viewer.goal`）與 `cockpit.opt.json` 算出，不會讓 3D 多畫一次。姿態由 `viewer-camera.mjs` 的 `onMoved()` 通知：使用者自己轉動時框消失；程式轉頭、拉近或「退回」時重新計算；換視角時收起。已選取的控制器由 3D 藍圈標示，框就不畫。

## 新增一個視角

**機內**：在 `src/views.mjs` 加一筆：位置 `p`、注視點 `t`（公尺；+x 向機尾、+y 向上、+z 向機長側）、垂直視角 `f`、需要看清楚文字時的最小水平視角 `across`（可省略；兩個數字，直向與橫向螢幕各一）、按鈕文字 `title`，以及選單位置 `area`。然後把 `area` 加進 `styles.css` 的 `.map`。按鈕會自動產生。

**機外**：在 `src/views-outside.mjs` 加一筆，另外要寫鏡頭離注視點的最近與最遠距離，以及窄螢幕上必須看得到的半徑 `radius`；`tall` 是直向螢幕專用的位置。`area` 加進 `styles.css` 的 `.map-outside`。手機轉向時，沒動過的視角會重新取景；使用者自己繞過或拉近過的，位置與注視點不變，只換視角大小（`writeOutsidePose()` 的 `own`）。`tests/outside.test.mjs` 會檢查鏡頭不會進入機身或地面。滑行時另外避開 `outside-solids-logic.mjs` 裡的建築與停著的飛機；改了機場的建築、停著的飛機或滑行路線，`tests/outside-solids.test.mjs` 會拿實際畫出來的機場檔案核對這份表。高 2.7 公尺的圍籬不在內。

## 新增機外活動部件或名稱

- 會動的部件：在 `src/aircraft-parts.mjs` 加一筆（上游物件名稱、轉軸、讀取狀態的函式、`name`、`text`），再重建機外模型。動作要跟隨**實際**狀態（例如 `state.flaps`），不可跟隨手柄。裝在另一個會動部件上時寫 `on`；兩端都接在別的部件上時（撐桿、致動器），用 `aircraft-linkage-logic.mjs` 算位置，另一端寫 `to`，測試會檢查全程沒有脫開。
- 行程、上下限與出處（或「示意」）寫在 `src/aircraft-moves-logic.mjs` 的 `MOVES`。不是公布值時一定要寫 `note`：部件在 `moves` 列出這個動作，點選後的說明就會帶上這一句，測試會檢查。
- 裝在起落架支柱上的艙門，在地面開著、收起後與蒙皮齊平，所以有兩個明暗值：貼圖裡是停機時的，`surface` 第四個位元組是關上時的，由 `doorsShut()` 切換。四周的蒙皮只烘焙一次，取艙門關上與打開兩者中較亮的。
- 可以打開的蓋子：規則與名稱在 `src/access-logic.mjs` 的 `ACCESS`，`state.access.at` 是現在開到哪裡（0 到 1），`targets` 是要去哪裡；畫面、鏡頭和上方螢幕只讀 `at`；「能不能啟動、離場」連正要打開的也擋。蒙皮上的切口與轉軸在 `service-parts.mjs` 的 `HATCHES` 或 `access-parts.mjs`，由 `scripts/aircraft/hatches.mjs`、`cowls.mjs` 從上游的蒙皮切下來，轉軸不在蒙皮上時建置會停止。蓋子後面的東西寫 `under: [蓋子]`，關著時不畫。寫 `later: true` 的放進另一個檔案 `equipment.glb`，打開蓋子或眼睛離它 4.5 公尺以內才下載；用的是機身那四張貼圖，下載後併進原有的批次，不會多畫一次。蓋子自己的內側留在主檔（部件名稱加 `Inside`），下載期間打開，蓋子本身是完整的，但開口裡面要等下載完才有東西；對面關著的那片從裡面看得到，所以 `under` 要把它一起寫上。和另一具引擎一樣的寫 `like`，檔案只存一份。會被哪個地勤打開寫在 `ground-services.mjs` 的 `covers`。大到會擋到鏡頭的，在 `outside-logic.mjs` 的 `OPEN_HULL` 加一筆。
- 模型的外觀：接縫、門框與逃生門的邊框在 `scripts/aircraft/seams.mjs`（由部件的外緣自動描出來），使用痕跡在 `wear.mjs`（只畫大片與有來源的痕跡；細條紋畫進貼圖會讓下載多出數百 KB，所以由 `src/outside-rivets-logic.mjs` 算），塗裝在 `livery.mjs`，自製形狀的工具在 `shapes.mjs`，切開之後由 `mend.mjs` 讓兩側的頂點一致，`seals.mjs` 在接縫下方加一圈橡膠條（否則接縫會漏出亮點），引擎罩裡的附件在 `accessories.mjs`，輪艙裡的管線在 `wells.mjs`。上游的平面由 `smooth.mjs` 彎成法線所描述的曲面，容許差寫在 `model.mjs` 的 `curved`：人會走近的機鼻、機腹與尾錐小，其餘大；門框、內側板和蒙皮共用的邊一起彎，否則門一開就看得到縫；蒙皮上的天線、皮托管與底座由 `fittings.mjs` 跟著移，否則會陷進去。放電刷與雷達罩導電條在 `pieces.mjs`，圓燈在 `lamps.mjs`，輪胎著地處的鼓起在 `tyres.mjs`，輪子的軟影沿圓周取平均在 `rolling.mjs`（輪子會轉，地面的影子不能跟著轉），機腹整流罩的封膠線在 `fairing.mjs`，金屬、橡膠與小零件的顏色和光澤在 `finish.mjs`。兩個 GLB 的節點由 `nodes.mjs` 寫出。容許差一改，`service-parts.mjs` 的轉軸可能離開蒙皮，建置會停止並說差多少。開口與門框的縫（`openings.mjs`）超過 1 公厘，或膠條（`seals.mjs`）露出蒙皮，建置也會停止，量到的數字寫在 `aircraft.json` 的 `joints`。自製的東西和蒙皮共用四張貼圖，不會多畫一次；貼圖放不下時建置會停止。
- 不動的部件：在 `src/aircraft-names.mjs` 寫名稱與一句說明，不必重建。
- 外形尺寸：公布值與來源在 `scripts/aircraft/dimensions.mjs`，差超過容許值時建置會停止。修正寫在 `src/aircraft-fit.mjs`：模型的點、轉軸和燈具都經過同一個函式，才不會分開。改了之後，`ground-layout.mjs` 的引擎、輪擋與方塊、`outside-logic.mjs` 的機身外形也要對照。
- 駕駛艙玻璃不必重建：外觀全在 `cockpit-glass.mjs` 的著色器裡，只作用在燈號為 `cockpit` 的面。每個像素先算反射（`environment-mirror.mjs` 的 `mirrored()`，斜看時變強），再沿視線找後面的遮光罩、主面板、座椅、後牆，或穿過對側的玻璃看到外面。座椅等的位置寫在 `INSIDE`，換座艙模型後要重新核對，測試會比對座位、地板與主要顯示器。艙內的亮度只來自 `deckLights()`：頂燈、泛光燈與有交流電的顯示器。天空和雲與窗外共用同一段著色器：`sky-shaders.mjs` 的 `skyTowards()`，改了雲的畫法，玻璃跟著變；換時刻時兩組雲也是同一個光。天空有自己的顯影曲線，`mirrored()` 把它換算回場景的光，天空圖片還沒到時改讀簡單的天空。玻璃的材質讀 14 張圖片，three.js 另外算進兩張（`BatchedMesh` 的零件位置），合計剛好是手機保證的 16 張，再加要先拿掉別的（測試數的是整個材質）。艙內開燈時每個像素走幾條視線，邊緣才不會有鋸齒：高畫質四條、中等兩條、最低一條。玻璃的計算都在飛機座標裡：位置、視線、太陽與燈光先用 `uToShip` 轉進來，只有查天空與地面時才用 `around()` 轉回場景座標。
- 重建前後，用 `node scripts/render-closeups.mjs --out 目錄` 各拍一次近照，並排比較。

### 讓飛機在機外動起來

機外只讀 `state.airframe`，沒有它就是停在停機位。會移動或飛行的模組每一步寫入**現在**的數值，角度與方向見 `parkedAirframe()` 的說明；超出行程的值會停在上下限。

| 欄位 | 由哪裡來（以 `motion-logic.mjs` 為例） |
| --- | --- |
| `gear` | 三支各自 0（收起）到 1（放下）；只有一個 `motion.gear` 時三支填同一個值。艙門與撐桿會自己跟上，手柄位置不可填入 |
| `compression` | 0 為離地全伸，1 為停機時的壓縮量；落地時應在數十分之一秒內變化，不可一步跳完 |
| `wheelSpeed` | 輪胎表面速度，公尺／秒；在地面等於地速，離地後遞減，煞車鎖死時為 0。畫面自己累加轉角 |
| `noseWheel` | 度，向右為正；`motion.noseWheel` 是弧度，要換算 |
| `stabiliser`、`elevator`、`aileron`、`rudder` | 舵面實際角度，後緣向上（方向舵向右）為正；沒有液壓的下垂仍由 `elevatorDroop`、`aileronDroop` 表示 |
| `reverser` | 兩具引擎各 0 到 1，填滑套實際位置 |

擾流板、縫翼、襟翼仍讀 `state.spoilers`、`state.slats`、`state.flaps`。`spoilers` 只有一組五片，左右同動；要做副翼協助側滾時須先改成左右各一組。機外模型以停機姿態建立，機身的俯仰、側滾與高度由場景移動，不在這裡。

已知問題：主起落架收放到中途時，側撐桿的中間關節會穿過支柱的前臂；收起後約有 4 到 5 公分露出機翼上表面。上游模型在機翼與支柱兩端畫出的插銷都得到同一條路線；逐一試過兩端的固定轉軸，不碰支柱的只有一個，但關節會高出機翼上表面約 37 公分。要改零件的外形才能解決，所以保留原樣，範圍由 `tests/aircraft-stays.test.mjs` 看住。鎖撐已改為往離開支柱的方向折，它的下段與致動器全程離支柱至少 2.5 公分；上段在中途會跟著側撐桿碰到支柱。

## 新增一項地勤服務

1. 在 `src/ground-services.mjs` 加一筆：`label`、`help`、各階段秒數 `seconds`（引用 `timing-logic.mjs`）、到場與離開時在路上的那幾秒 `way`、人員打開與關上艙門的時刻 `opensAt`、`shutsAt`（示意）、訊息 `texts`、會擋住哪具引擎 `blocks`，以及需要的條件。面板按鈕會自動產生。
2. 在 `src/ground-layout.mjs` 寫車輛停放點、行進路線與使用的外形 `model`。服務會用到艙門時，在服務表寫 `door`：艙門就由服務負責，作業中不能從面板關上。`tests/ground.test.mjs` 會檢查車輛不碰到飛機、不停在危險區。
3. 需要人員時，加到 `src/ground-crew-logic.mjs`，他做的事寫成 `src/ground-duties-logic.mjs` 裡的班表；`tests/ground-duties.test.mjs` 會檢查沒有人跳位、穿過車輛或站著不動；需要新的車型時，加到 `scripts/ground/vehicles.mjs`（會升到艙門的在 `vehicles-at-doors.mjs`，共用零件在 `vehicle-kit.mjs`，姿勢在 `poses.mjs`）並重建地勤素材。

任何車輛到場或艙門打開，都會取消開車許可。這條規則在 `ground-logic.mjs`，新服務不必自己處理。

## 飛機移動時的顯示器

- PFD、ND、備用儀表只讀 `flightData(state)`，不讀 `state.motion`，也不讀場景的方位與標高；FCU 的選定值只畫成青色目標。停在 88 號停機位的航向是 187°，窗外的圖片以同一個停機位為原點，所以螢幕與窗外一致。
- V 速度與推力等級來自 `shownPlan(state)`：滑行起飛前是 `plannedTakeoff()` 的計畫，之後是正在執行的 `motion.plan`。SRS 期間速度目標是洋紅色的 V2；爬升時沒有速度目標，並寫明示範不採用 FCU 的速度，因為程式不照它飛。
- 畫面的方向（地平線、升降率、刻度、風向箭頭、舵面）由 `tests/displays-direction.test.mjs` 依實際畫出的位置檢查。
- 模式欄只寫 `flightModes()` 給的字，並一定附上「示範模式，不是認證的自動飛行系統」。
- 靜止時，改變的畫面全部立刻重畫。移動時由 `repaint(rows, state, now)` 決定，一格最多上傳一張：PFD 每秒最多 15 次、ND 10 次、E/WD 與小窗 5 次、其他 2 次；跟不上時大家一起變慢，不會有人輪不到。
- 移動時要每一格呼叫 `displays.update(state, now, screens.rows)`，小窗與平板才會一起排隊；`viewer.mjs` 目前還是每 0.5 秒分開呼叫一次。

## 新增一種聲音

1. 在 `src/audio-items.mjs` 的 `ITEMS` 加一筆。錄音寫在 `samples`，並在 `scripts/build-audio.sh` 加上來源與剪輯方式；合成音的波形寫在 `audio-beds.mjs`。
2. 持續的聲音寫在 `loops`：`hear(state)` 決定何時多大聲，`place` 是座艙內與機外的音量，`from` 是它在飛機上的位置，`leak` 是艙門全開時座艙內再加多少。同一段樣本不要同時從內外兩條一起播：起點是隨機的，兩條會相加或相消。位置登記在 `mix-logic.mjs` 的 `SOURCES`，距離、方向、機身遮擋與悶音就會自動套用。各地方的音量、遮擋與退讓的數字只放在 `mix-logic.mjs`；`audio-items.mjs` 只寫聲音本身多大。持續的聲音都會經過 `TONE` 加厚低音；按鍵、鐘聲、警告與語音不會（在機外從開著的門聽到的繼電器與鐘聲例外，也會跟著退讓）。
   每個地方該多大聲，寫在 `tests/real-levels.mjs`（真實分貝與換算）；`browser-sound.mjs` 逐格比對，差超過 1.5 dB 就失敗。加了或調了持續的聲音，要跟著調到過。
3. 按下去的聲音寫在 `clicks`，由 `audio-samples.mjs` 的 `clickFor()` 指定給控制器；由狀態引起的寫在 `audioEvents()`。
   引擎有三層，要分開聽得到：風扇（`fan`，平滑的氣流加一條平穩的音，不能隨每一圈起伏；推力起來後加上哨聲 `whine`，葉片通過的頻率與 2、3、4 倍；從 `inlet`，前方為主。低音的各層只能是噪音，間隔相同的一條條低音就是螺旋槳，`audio-fan.test.mjs` 守著）、核心機（`core`、`deep`、`shaft`，從 `jet`）、尾管噴氣（`wash` 從 `pipe`、`Thrust` 從 `plume`，後方為主）。手機喇叭放不出約 150 Hz 以下，所以每一層都要有 300 Hz 以上的倍音；調的時候看的是「各層」與「300 Hz 以上」的數字，不只看總音量。
4. 警告音寫 `alert: true`，講話時不會變小。單次播放的聲音本來就不會。`audioEvents()` 的聲音（繼電器、鐘聲）是座艙自己發出的：在機外要從開著的 L1 或 R1 才聽得到；`press()` 是手指的回饋，在機外小聲保留。
5. `audio.mjs` 只負責播放，通常不必改。先跑 `node --test tests/*.test.mjs`，再跑 `node tests/browser-sound.mjs`：它用瀏覽器算出最大聲時有沒有破音，以及準備聲音要花多久。

**改回某一種聲音**：每一筆都有 `now` 與 `before`。把它的代號加進同一檔的 `PUT_BACK`，執行 `bash scripts/build-audio.sh`，錄音也會照以前的方式剪。

**聲音跟著網頁走**：網頁隱藏時 `audio.mjs` 會停住整個聲音環境，回來時依當下的狀態重新套用；塔台示範則直接停止。接著上次時，`sounds.mjs` 用讀回的狀態開始播放。繪圖環境遺失只重建 3D 畫面，聲音環境不重建：位置先回到座艙內；使用者原本在機外時，`app.mjs` 的 `goOn()` 會重新打開機外視角，聲音跟著回到機外。`browser-sound.mjs` 的最後一段檢查這三種情形。

**講話時退讓多少**：每種聲音準備好時，`loudness-logic.mjs` 量一次它有多大聲；`audio.mjs` 的 `backgroundNow()` 把正在播的加起來，就知道當下的背景。`speechLevel()` 讓背景至少退 6 dB，並比語音低約 10 LU，最多退 17.1 dB（引擎旁、起飛推力時）；講完之後以每秒相同的 dB 回來。講話途中背景變大（換到引擎旁）會再退；下一句只需要退得較少時，背景以每半秒最多 4 dB 回升。不用邊播邊聽，換視角之前就算得出來。

**換地方**：

- 座艙內與機外之間：`audio-mixer.mjs` 開一個新的「場景」，原來的聲音連同路徑原封不動地淡出，新的淡入，0.5 秒，中間沒有洞。新的場景在 `arrive()` 之前沒有聲音。
- 機外換機外：`app.mjs` 的 `placeChanged()` 立刻用 `setEar(位置, true)` 告訴聲音，同樣換場景，0.15 秒。手指拖著鏡頭時不換場景，維持 0.6 秒跟隨。
- 不會突然變大：`arrivalPlan()` 把還在淡出的場景一起算進去，從最近半秒內最小聲的時候算起，每半秒最多大 4 dB。所以連續快按幾個視角，也不會比按一次更大聲。
- 晚到的錄音（網路慢）用 1.5 到 4 秒淡入，加得越多越慢，見 `lateFade()`。
- 座艙內：音量不隨視角改變，只有左右跟著頭轉，最多偏 0.35。

**限幅**：從 −2 dBFS 開始作用，也就是語音檔的最高點，所以單獨一段語音不會被壓小；再高的部分由後面的圓滑上限接住。瀏覽器的壓縮器會自己加上增益（−2 dB 時約 1.1 dB），`makeUp()` 算出這個值再扣掉，所以平常的聲音不會變大。

## 新增一個系統顯示頁

在合適的 `displays-sd-*-logic.mjs` 寫一個 `{fields, paint}`，並登記在 `displays-sd-logic.mjs` 的 `PAGES`。`fields` 是 `[名稱, 讀取函式]` 的清單：`paint` 只能使用這裡列出的值，這些值改變時才會重畫，因此不會漏畫。讀取函式每一幀都會執行，不可以建立物件或字串。要有按鍵時，再到 `controls-ecam.mjs` 加一筆。

## 小型顯示窗與平板

每個小窗、每一個平板分頁都是一個獨立的 `*-logic.mjs`，登記在一張表。把那一筆的 `on` 改成 `false` 就會關閉，其他的照常運作；兩台平板整個拿掉，則把 `tablet-rules-logic.mjs` 的 `TABLETS_ON` 改成 `false`。執行時某一個小窗出錯，只有它變暗；某一個分頁出錯，只有它寫「這一頁無法顯示」，其他分頁仍可點。兩者都會列在「診斷」。

- **小窗**：寫 `{id, on, name, size, places, lit, fields, paint, tell}`，登記在 `screens-logic.mjs` 的 `ALL_SCREENS`，欄位說明在該檔開頭。`fields` 和系統顯示頁相同：`paint` 只能用這裡列出的值。還沒有功能的窗寫在 `screen-unbuilt-logic.mjs`，不可顯示假數字。
- **平板分頁**：寫 `{id, on, title, parts, note, rows(state, part)}`（某一部分要不同的註記時加 `notes`），登記在 `tablet-logic.mjs` 的 `ALL_PAGES`。分頁只提供一列一列的資料，每部分最多五列；畫法、日夜兩組顏色與可點的範圍由 `tablet-kit-logic.mjs` 統一處理。沒有模擬的電量與網路不畫圖示。列上的勾只能來自實際狀態；`go` 說明點下去要帶到哪個控制器、視角或地勤面板。`touch` 則是點下去直接改變狀態（接受載重表）或翻到下一頁（起飛簡報）。網站上的按鈕帶人去看某一頁時用 `{look}`：不算使用者自己選的頁，看的時候不會自動換頁，離開後（`{leave}`）回到原來那一頁。`{finish}` 是看完了：網頁帶人離開平板，和「退回」一樣，不改狀態。某些部分要自己數頁時加 `counts`。另有三個選用欄位：`mark` 是列前面的小圖示（種類在 `tablet-marks-logic.mjs`），`share` 是 0 到 1 的橫條，`tone` 是數值的顏色（`green` 正常、`amber` 要注意、`act` 藍色，下一個動作）。沒有資料時寫 `NO_DATA`，不留舊值也不猜。會一直跳動的數字不要放進列裡，否則平板會不停重畫。
- **分頁列的寬度**：`tabPlaces()` 依名稱長短分配，放不下就丟出錯誤，單元測試會先擋下。現在六頁大約是上限：再加機場圖、航路圖、降落三頁時，要先改成兩排或另一種選單。
- **依階段自動換頁**：`tablet-phase-logic.mjs` 的 `phaseOf()` 只看實際狀態（匯流排有沒有電、引擎有沒有運轉、停機位有沒有車輛或人員、離場走到哪個階段），不看選定的目標；`PHASES` 寫出每個階段看哪一頁的哪一部分。`sim.mjs` 每次改變狀態後呼叫 `settleTablet()`：階段改變時換頁一次，平板關著時也算。使用者自己選的頁面（`chosen`）不會被換掉；回到有藍點的分頁，或把平板關掉再開，就恢復自動。新增或改變階段只要改這一張表。

| 階段 | 什麼時候 | 頁面 |
| --- | --- | --- |
| 冷艙 | 匯流排沒有交流電 | 航班 |
| 供電與校準 | 有交流電 | 檢查單「供電與慣性」 |
| 上客、裝貨、加油 | 停機位有車輛或人員 | 地勤「車輛與人員」 |
| 最後載重表 | 不會再有東西上機、貨艙門關著，還沒請人關艙門，防撞燈與 ENG MODE 也還沒開；車輛提早離開時也算；引擎一燒油就不再算 | 離場「最後載重表」 |
| 準備啟動引擎 | 有電且防撞燈打開或 ENG MODE 轉到 IGN/START；正在確認或已確認四周淨空；或只有一具引擎啟動中、運轉中 | 離場 |
| 引擎運轉 | 兩具引擎都在運轉 | 檢查單「啟動引擎之後」 |
| 後推、滑行、起飛與爬升 | 離場的階段 | 暫時是離場；機場圖與航路圖做好後改 |
| 停妥關車 | 引擎運轉過，關掉其中一具的 MASTER 之後，直到開始準備下一次 | 檢查單「停妥之後」 |

「開始準備下一次」是指：「停妥之後」整份完成過，然後又打開防撞燈、燃油泵，或把當時關著或之後關掉的電池、交流電、慣性系統、APU、IGN/START 重新打開。一直開著的不算，單純斷電也不算。這份記憶是平板的 `rest`，跟著存檔。

- **天氣只有一份**：雲在 `sky-logic.mjs`，能見度在 `environment-logic.mjs`，風、溫度與 QNH 在 `air-logic.mjs`；`weather-logic.mjs` 把它們寫成報告的樣子，通播與天氣頁都用它，儀表的風也是同一個 `WIND`。改了任何一個會念出來的數值，通播要重新錄製（`scripts/build-atc.mjs --only`）；`tests/atc.test.mjs` 用上面說的雜湊擋下不一致。
- **位置**：角點以公尺寫在表裡，順序是乘員看到的左上、右上、右下、左下。更換座艙模型後要重新核對。平板的兩個視角選在平板的列看起來水平的位置，畫面偏上，讓逐步引導蓋不到任何一列；`tests/tablet.test.mjs` 會檢查。在有 `across` 的視角，網頁加上 `is-reading`（`styles.css`）：字幕改到平板下方，訊息移開，橫向手機的狀態列改成直排；`tests/browser-screens.mjs` 用每一句字幕檢查。`tests/screens.test.mjs` 會檢查模型裡每一片螢幕玻璃都有人負責。

全部小窗合成一次繪製、共用一張 512×512 的圖（約 1.4 MB）；兩台平板也是一次繪製，開啟時 1024×768（約 4.2 MB，低畫質 768×576），關閉時 512×384。只有內容改變時才重畫。

## 新增一個系統

1. 建立 `src/<系統>-logic.mjs`：
   - 使用者動作寫成函式，修改狀態並回傳句子。
   - 隨時間變化的部分寫成 `advance…(state, seconds)`。
   - 失去電源等供應時的後果也寫在這裡，不要讓狀態停在半途。
2. 在 `sim.mjs` 的 `initialState()` 加欄位並註明單位，在 `step()` 呼叫它，並在 `needsTick()` 說明何時還在變化。
3. 每個常數都要註明公開來源；沒有來源就標「示意」。
4. 測試正常流程，也測試中途斷電、順序錯誤和長時間間隔。把「不可能出現的狀態」加進 `tests/sequences.test.mjs`：它會隨機操作所有控制器、艙門與地勤，並確認逐步引導總能走到可以後推，之後兩具引擎也啟動得了。`SEQUENCES=300 node --test tests/sequences.test.mjs` 可跑更久。`tests/pressing.test.mjs` 接著走到起飛：停機位與途中亂按、重新載入，之後只照引導和離場列；`PRESSING=60` 跑 60 輪，`PRESSING=61-120` 跑那幾輪。

## 新增一段隨機對話或機組廣播

**真實新聞對話只用在搞笑的隨機對話（`chatter`）。** 流程裡的塔台許可用標準用語自己寫（`tower-calls.mjs`），標「示意」，不引用新聞對話（使用者 2026-12-25）。改了台詞要重錄：`node scripts/build-atc.mjs --set tower --only 句子代號`。

塔台何時開口由 `tower-logic.mjs` 決定：許可真的下來才說；有人在說話就等，過期的不補；快轉與跳段時不說。放行要旅客真的坐好，一次離場只說一次。網頁在背景時不說，被切斷的那段回來再說。開始後推後，隨機對話不播。

1. 真實通話寫在 `chatter-radio.mjs`：只收報導引述的原句，每一句都要在 `quotedIn` 寫明是哪幾篇；刪節標「（略）」，私人姓名不寫。報導取材自別家時，在它的 `sources` 補第三欄（那篇的代號或通訊社名稱），互相轉載的只算一個出處。只有一個出處的句子，畫面會自動標「證據較弱」，這時 `weak` 必填。
2. 機組廣播寫在 `chatter-cabin.mjs`，只播英文、附中文字幕。需要開著門或引擎停止才合理的，寫在 `needs`；座艙長的廣播是從開著的駕駛艙門傳進來，一律要 `engineOff`。
3. 數字、縮寫與念錯的字的念法寫在 `scripts/chatter-speech.mjs`，再執行 `node scripts/build-chatter.mjs --only 段落代號`。`NOTICE.txt` 會一併更新。
4. 每句的 `wait` 是回覆前的秒數範圍，播放時才抽出實際長度，不錄進聲音檔。
5. 新的警告音要加進 `chatter-logic.mjs` 的 `aircraftFacts()`，隨機對話才會讓開。飛機是否還在停機位，讀 `state.motion.phase`：不是 `parked` 就不播；沒有 `motion` 時一律當成停著。

### 機組、座艙長與耳機員的對話

- 每一句只寫一次：離場列也會顯示的中文在 `departure-texts.mjs` 的 `CREW` 與 `PURSER`，英文在 `crew-calls.mjs`，檢查單的項目在 `checklist-read-logic.mjs`。改了英文要重錄：`node scripts/build-atc.mjs --set crew --only 句子代號`。
- 有人問，機長就要在幾秒內回答，不能等使用者。後推路上的回答寫在 `CREW` 同一階段；停機位上由 `boardsLater()` 決定先回「請稍等」：還沒加完油就跟問題連成同一段（字幕不會中斷），否則安靜 12 秒後才回，使用者先按了就不說。關艙門也一樣有先後：按「淨空」或「開始後推」就是回答座艙長，話先說完，8 秒後才關門、請走登機梯（`cabin-door-logic.mjs`）；別人正在說話時，`tower.mjs` 用 `answerWaits()` 請它等，最多 40 秒（示意）；安靜、快轉、頁面隱藏時不等；旅客還在上機就按的，等他們坐好、座艙長問過才算。
- 不屬於某一階段開頭的話，記在 `s.departure` 裡自己的欄位，不另加階段，也不存檔：`start`（每具引擎啟動前的問答）與 `cabin`（座艙長的報告）。重新載入後再說一次，不會卡住。
- 起飛喊話跟著飛機實際的空速與高度，判斷用 `takeoff-program-logic.mjs` 的 `callsBetween()`，不看時間表。這幾段先抓好，不等網路；說話時引擎聲最多只降約 10 分貝。
- 太晚就不補：同一階段過 12 秒、下一階段過 6 秒，起飛時過 3 秒。快轉、跳段、重新載入都不補說。
- 檢查單不擋任何事：沒有人回答，離場照樣往下走。離場還缺東西時，先說缺什麼，檢查單讓開。

## 真實時間的規則

`timing-logic.mjs` 是唯一的時間表，`inertial-cycle-logic.mjs`、`apu-cycle-logic.mjs`、`system-timer-logic.mjs` 依它推進。慣導與 APU 已經接到網頁；`system-timer-logic.mjs` 已有測試，但還沒有接上，那些時間網頁用的是舊的。

1. `inertial-cycle-logic.mjs` 管一組慣導隨時間的變化，`inertial-logic.mjs` 把三組接到旋鈕、電源與文字。`apu-cycle-logic.mjs` 與 `apu-logic.mjs` 也是這樣分工。
2. 備用儀表已經用真實的 90 秒，寫在 `standby-logic.mjs` 的 `ISIS_INIT_SECONDS`，和 `TIMES.standbyTest` 相同；接上時改讀 `TIMES`，不可留兩份。
3. `s.ir` 是旋鈕，`s.inertial` 是三組慣導實際做到哪裡，只有 `inertial-logic.mjs` 寫它。`settleInertial()` 在每次操作之後都會讓慣導跟上旋鈕與電源，所以極短的斷電也不會漏掉。
4. 畫面只問四個函式：`irAir()`（空速與高度，3 秒）、`irAttitude()`（30 秒）、`irHeading()`（300 秒）、`irNavigates()`（位置與地速，331 秒）。`irShown()` 把它們合成一個數字，左右兩側相同時共用一張貼圖。
5. 平板檢查單與起飛前的條件要等校準完成；逐步引導只要求把旋鈕轉到 NAV，不等校準，否則使用者會卡住五分半。
6. `s.apu` 是 APU 實際的狀態。`apuMaster`、`apuStarting`、`apuAvailable`、`apuSeconds`、`apuN`、`apuBleed` 只是同一件事的舊名稱，由 `apu-logic.mjs` 寫，別的地方只能讀；新的程式讀 `s.apu`。用過引氣後要冷卻，那段時間 `apuAvailable` 已經是否：不供電，也不供氣。
7. 聲音依 `apuLater()` 排程，它問的是同一份規則，所以音高與畫面上的轉速一致。
8. 儲存的航程讀回時用 `restoreInertial()` 與 `restoreApu()`：不可能的內容、或與旋鈕不符的，那一組慣導就重新校準，APU 則是關著。`motion`、`departure`、`airframe`、`groundSpoilers` 由起飛示範改變；離場的部分由 `departure-save-logic.mjs` 讀回。只有開發用的 `?depart` 開始的航程不存。

## 飛機移動的規則

網頁由 `departure.mjs` 使用這些模組，移動與系統都走同一個時鐘。引導做完（或使用者關掉引導）而飛機有自己的電力時，才下載「離場」那一部分，離場列出現在引導列的位置。規則：

1. 狀態已有 `motion`、`departure`、`airframe` 與 `groundSpoilers`。只有 `motion-logic.mjs` 可以寫 `state.motion`；FCU 的目標值不得進入它。
2. 時間只由 `runner.mjs` 推進，見下一節：`motion` 步驟呼叫 `advanceMotion()`（回傳要喊的話），`system` 步驟先呼叫 `advance()` 再呼叫 `advanceDeparture()`。測試用 `tests/motion-kit.mjs`。`timeStops()`（`departure-time-logic.mjs`）為真時（在空中結束）在步驟裡呼叫 `runner.pause()`，否則引擎會繼續耗油；按「再起飛一次」或「回到停機位」後呼叫 `resume()` 與 `jumped()`。
3. `state.motion` 的 `u`、`v` 是兩組主輪中間的位置，座標定義在 `airport-logic.mjs`；`departure-texts.mjs` 的 `NOTES` 說明哪些是示意，要顯示給使用者。
4. 按下後推後，就不能再呼叫地勤車輛、接電源線或開門：先問 `standRefusal()`，有理由就停用並顯示理由。`onStand()` 不夠，因為等待許可與接航機拖車時它仍為真。規則本身也會把闖入的車輛請走，或讓飛機停下並由 `stopReason()` 說明原因；`openNeeds()` 列出目前在等什麼。
5. 滑行用飛機自己的推力：引擎先加速，推力超過重量的 4 % 才會動，煞車由規則操作。慢車以上的 EGT 由 `engine-logic.mjs` 依 N1 計算（示意）。
6. 路線表與航機拖車的計畫第一次使用時計算一次（約 60 毫秒），請在載入時先呼叫 `tugPlan(OUR_STAND)`，它也會建好 `ourRoute()`。航機拖車的種類只由 `airport-logic.mjs` 的 `tugKindOf()` 決定，別處不得寫機位號碼。目前只有拖桿車的規則；空橋機位的無拖桿車還沒有。88 號以外的機位還沒有後推路線，要求計畫會直接報錯。
7. 後推的順序在 `STAGES`：`clearing`（車輛離開、艙門關好）→ `cabinReady` → `coupling` → `askPushback`（塔台）→ `confirmPush`（耳機員說地面淨空，之後才要求防撞燈）→ `chocks` → `brakesOff` → `pushback`。停留煞車設定好，航機拖車才會來接；輪擋還在時煞車放不開（`heldText()`）。只有存檔或舊狀態會在接桿途中沒有煞車：拖車停在插銷前 0.5 公尺等（計畫的 `brakeUntil`，接桿第 44.5 秒）。`chocks` 時地勤在主輪旁，`startBlockedBy()` 不讓引擎啟動；已經有引擎在轉時，翼尖人員留在原位，只有耳機員拿鼻輪的輪擋。放開煞車由使用者做，示範程式不代勞。地面與客艙的話在 `CREW`，依階段與秒數排列；離場列在沒有缺項時顯示最近的一句（`saidNow()`）。後推時啟動引擎：由航機拖車固定飛機，停留煞車必須放開；`start-checks-logic.mjs` 已依 `s.departure.tug` 判斷。後推完成後，使用者設定停留煞車、兩具引擎都在運轉，航機拖車才脫離。
8. 起飛示範中，停留煞車、減速板與襟翼手柄由示範程式操作，FCU 速度旋鈕也鎖住，因為程式不照它飛（`HELD_CONTROLS`）。移動任何控制器前先問 `departure-logic.mjs` 的 `heldText()`，有文字就不移動並顯示它。規則每一步都會把前三項放回，所以畫面與動作不會不一致。ENG MASTER 不在其中：關掉它就是引擎失效。
   - 地面擾流板：動作只把 `s.groundSpoilers` 設為 1，`flight-controls-logic.mjs` 依液壓與供電移動面板；升力與阻力依面板的實際角度計算。
9. 收起落架的秒數讀 `timing-logic.mjs` 的 `TIMES`；航機拖車接上與脫離的秒數依機位而不同，讀 `stageSeconds(s)`（88 號位的值也來自 `TIMES`）。其他真實時間接上時也一樣，不可留兩份。
10. 三組慣導校準完成才能離開停機位，起飛前再查一次；校準中移動飛機會重新開始校準。`advanceInertial()` 讀 `state.motion.groundSpeed`，沒有 `motion` 時當成停著。
11. 隨機對話已經會讀 `state.motion.phase`，離開停機位就不播。
12. 到達跑道、收到起飛許可（`askTakeoff`，10 秒）、最後的燈也開好後，10 秒自動起飛（`lineUp`）；`holdTakeoff()` 會讓它等使用者，在跑道上設定停留煞車也一樣，之後放開煞車也不會自動開始。離開停機位後保存的飛行，恢復後一律等使用者按「開始起飛」；「再起飛一次」也是。
    - 後推前要求的項目（自己的電力、慣導、航行燈、三個標示、FCU 高度高於 3,000 呎；防撞燈從 `confirmPush` 的最後起）在航機拖車開始推之前一直檢查；燃油只在按「開始後推」時問一次（1,500 公斤），起飛前再問 1,000 公斤。
    - 燈的要求全部來自 `lights-order-logic.mjs` 的 `at`。滑行燈與頻閃燈要等塔台回答後才要求（同一階段的第 10 秒起），那時耳機員已經走開（`tug-crew-logic.mjs` 的 `headsetNear()`；他在 `afterStart` 走開，這一階段至少等他走完）。唯一的例外是機長回應插銷手勢的那一閃（`flashTaxiLight()`，示意）：1.5 秒，人在光束旁邊很遠，開關真的動。示範程式不再替使用者開燈。
    - 刺眼的燈在耳機員走開前打不開（`lightRefusal()`）；回到停機位，或舊存檔停在地勤還在機頭前的階段時，`crewLightsOff()` 把它們關掉，並回報關了哪些。停機位上看 `crewNear()`：電源線有人來去、淨空中或已許可啟動。燈亮著就不請人到機頭前（`noseRefusal()`），引導會先要求關燈。
    - 途中關掉的燈與標示由 `TO_FLY` 再要求一次；起飛前還要轉到更亮位置的（NOSE）只在那時要求。
    - `exitSigns()`（`signs-logic.mjs`）給出客艙 EXIT 標示亮不亮；目前還沒有畫面使用。
    - `cabinLight(state, dark)`（`lighting-logic.mjs`）給出客艙亮度 0 到 1；目前還沒有畫面使用。機外畫面拿不到 `state.scene`，要自己傳 `dark`。
    - `openNeeds()` 的 `control` 永遠是下一個有用的動作，沒有就是只能等待。`stageText()` 在飛機停在路上時就是 `stopReason()`。
13. 天氣改變時呼叫 `setWeather(s.departure, id)`，頁面開啟與恢復飛行後也要呼叫一次。起飛開始後，計畫不再改變。
14. `motion.driver` 是誰真的在操作：`route` 照路線表走，`hand` 是使用者，`join` 是示範程式從使用者手上接回去之後。使用者的選擇是 `departure.byHand`。只有 `route` 的位置等於路線表；其他時候 `motion.way` 是離飛機最近的路線位置，`furthest` 是到過的最遠處（拖車依它離開）。設計見 [HAND-TAXI](HAND-TAXI.zh-TW.md)。
15. 其他車輛與飛機要避開 `ownReservation()` 占用的地面；`motion-logic.mjs` 不會避讓它們。
16. 保存：`departure-save-logic.mjs` 的 `restoreDeparture()` 只相信階段、路線上的距離與階段內的秒數，以及手動滑行時站得住的位置，其餘重新計算；恢復後飛機一定停著，使用者按「繼續」（`resumeTaxi()`）之前不會動，等航機拖車或等許可時保存的也一樣。

### 燈看起來的樣子

- 星芒是鏡頭裡的東西，不是場景裡的：畫在所有東西上面，亮度由「看不看得到這盞燈」乘上去，所以被擋住時整個一起淡掉，不會切一半。全部的燈合成一次繪製（`lamp-stars.mjs`），用四邊形而不用點，因為手機的點有大小上限。大小與亮度為示意。
- 飛機擋住自己的燈，查 `lamp-sight-data.mjs`；車輛、人員與航廈是方塊；飛機擋住車燈與指揮棒，用幾根圓柱近似。襟翼、起落架與艙門的位置以停機時計算。
- 要多一盞燈：在 `aircraft-stars-logic.mjs` 加一筆，重跑 `bake-lamp-sight.mjs`，在 `aircraft-lights.mjs` 給亮度。會動的東西（車、人）用 `stars.add(清單)`，自己更新位置與 `level`。
- 客艙窗不是貼圖：`cabin-windows.mjs` 由窗戶往裡面追一條光，看打到牆、行李櫃、天花板還是椅背。遮陽板拉下多少寫在玻璃頂點的第四個數字。
- 停放飛機的燈是窗外場景的小點，只有幾個像素，沒有星芒。

### 移動時的畫面與開發用開關 `?depart`

使用者用離場列離開停機位，不需要開關。網址加 `?depart` 只多出開發用的面板，可以把飛機放到路上任何一處；網頁上不提到它。開關只有 `depart-switch-logic.mjs` 一處。

- 參數：`&at=` 是 `depart-script-logic.mjs` 的地點（`stand`、`push60`、`push95`、`turn`、`taxi`、`hold`、`lineUp`、`roll100`、`rotate`、`ft500`、`ft2000`；下雨與起霧時示範在雲底結束，沒有 `ft2000`）、沿路線的公尺數，或某階段的第幾秒（`coupling:40`）；`&run` 立刻開始；`&speed=4`；`&panel=0` 隱藏面板；`&alone` 之後缺的開關由畫面前的人按，程式不代按。飛機不是直接擺過去，而是不畫圖地從停機位跑到那裡，所以速度、引擎與燈都對得上。
- 加了開關就不保存飛行。
- 機外鏡頭跟著飛機，但保持水平、轉得慢一點（`followFrame()`）；`clampFollowing()` 讓它不進入機身、地面與車輛。拖車與地勤人員只在機外畫面裡畫，從座艙看不到；夜裡看得到地面指揮員手上的棒子（只有光）。
- 飛機離開機位時，`viewer.leave()` 把鋪面與拖車交給窗外、請行駛的車輛等在路口（`roadHeld()`）。
- 三個座標：場景固定；座艙、手指、標記與兩個既有鏡頭都在飛機座標；`viewer-pose.mjs` 的第三個鏡頭等於「飛機姿態 × 遠鏡頭」，只用來畫窗外。只設定它的位置與方向，不直接寫矩陣。
- 每張畫面的次序：`runner.frame()` → 機外活動部件 → 兩步之間的姿態 → 鏡頭 → 窗外看得到什麼 → 顯示器（移動時每張畫面最多重畫一個）→ 陽光 → 繪製。飛機換了位置（`runner.jumps` 變大）時，不與之前的位置混合。
- 屬於飛機、卻和窗外一起畫的東西（玻璃上的雨）使用飛機座標的矩陣，離原點幾公里也不會抖動。著色器裡的差異由 `uAway`、`uReach`、`uToShip` 這幾個值控制，停在機位時和原本相同。
- 一塊地只有一個主人：烘焙的地面圖只在它依 88 號停機位製作時才畫，而且只畫 `BAKED_GROUND` 圓內、`PICTURE_NORTH` 以南；其餘是 `pavement.mjs` 的鋪面。地面圖是給停機位上的眼睛看的，離開後近看就糊，所以圓內停機位與機頭前道路的標線不在圖裡（`groundInPicture()`），由 `painted-lines-logic.mjs` 的形狀畫；飛機旁那張清楚的機坪圖也一樣。`groundAt()` 仍算得出整片地面，測試用它比對位置。圖裡的混凝土只有深淺、沒有色調，壓縮後才不會出現色塊。停機位的使用痕跡在 `scripts/apron-wear.mjs`，畫進地面圖；滑行道與引導線旁的胎痕只在 `rubber-logic.mjs` 的 `filmAt()`：算成一張圖，地面圖（圓內）與鋪面都讀它，圓外的地面圖由產生程式用同一個函式畫進去。鋪面外是真實地面（`land.mjs`）；機場範圍內它放平並低 0.5 公尺。
- 真實地面只列出看得到的塊。鏡頭轉動**或前進**都要重列：起飛滑跑時方向不變，只看轉動會在跑道旁留下一個洞。
- 標線、瀝青、混凝土與烘焙的地面在同一平面上，深度依次往後推一小段（眼睛高度的千分之幾），否則會互相穿透。真實地面在機場範圍內也往後推，所以海面推得比它更後面（`DEPTH.sea`）。面的邊長不超過 160 公尺，太長的面在近處深度不準，標線會時有時無。
- 天黑時，飛機自己的燈照亮範圍內的一切：機坪圖、鋪面、標線、草地、建築、行駛的車輛、停放的飛機、人員、地勤車輛、飛機自己與雨絲。全部呼叫同一個 `shipLight(p, n)`（`ship-light-logic.mjs`），`p` 是場景座標、`n` 是表面方向。新的材質要接就把 `SHIP_LIGHT` 放進著色器一次；用 `environment.mjs` 的 `make()` 建的已經有它的 uniform。
- 光束固定在飛機座標，著色器先把那一點換進飛機座標，所以抬頭、傾斜、離地不必另外寫。強度照真燈的 cd 與距離平方，立著的東西比平地亮得多；眼睛能同時看清很亮與很暗的東西，畫面不能，所以加上去之前先壓縮（`RESPONSE`，示意）。地面反光照到機鼻下方是 `BOUNCE`，也是示意：它留在地面裡、不跟著機頭抬起，不照水平的地面，離地約 12 公尺就沒有了。JS 版是 `lightAt()`，和著色器算同一件事，測試用它；改一邊就要改另一邊。天色多暗只有一個數（`createShipLight()` 的 `dark`），飛機的燈與座艙看到的指揮棒共用。柏油與標線會把低角度的光送回燈的方向，眼睛就在那裡，所以比混凝土多亮 `SENT_BACK` 倍（示意）。沒有做：別的東西擋住這些光（車後沒有影子）、雲與霧裡的光柱、遠處全景圖上的建築。燈的位置取自模型；真機的燈朝下幾度沒有來源，1.2° 到 4° 是示意。
- 機身的反光（中、高畫質）：天空、雲與天際線畫成一張 128 或 256 像素的圓形小圖，光線改變或每 2 秒才重畫一次；整個場景**不會**再畫第二次。地面不在小圖裡，由每個像素算反射光線落在機坪哪一點，再查陰影與機坪圖，所以機腹映出的影子與標線在正確的位置。小圖在 `outside.beforePicture()` 裡畫，自己組畫面的人（例如拍影片）要先呼叫它。
- 漆面靠模型寫的粗糙度 0.33、金屬 0 認出來，重做模型時改了這個值，`PAINT.was` 要一起改。輪胎、暗色塗料與塑膠維持原來的漸層。
- 中畫質（多數手機）省掉最貴的讀取：漆面與金屬只映出地面的平均顏色與影子，不映標線；起伏只算在機身上，風扇葉片不映四周；石粒只在近處讀，而且自己算要讀哪一級縮圖，軟體繪圖下比讓繪圖介面決定省一大半。改這裡時要重量，中畫質的上限是比改之前多 15%。
- 地面的質感由兩張算出來的小圖加上原有的 `grain` 組成，沒有下載檔。同一張圖用兩種大小、兩個角度疊起來，看不出重複；縮小後平均為零，遠看不閃。`uFine` 是 0 時（低畫質）全部不算，畫面和以前一樣。
- 濕地面的倒影：天空取自同一張小圖，飛機是簡單外形加上白、灰、綠三色，飛機的燈是拉長的光條。車輛與人不在倒影裡。
- 機坪高桿燈的光隨距離減弱（`FLOOD_LIGHT`），地面與機外模型用同一份，所以飛機到了跑道上就是暗的。
- 轉彎快於每秒 0.3 度時，座艙的陰影圖最多每 250 毫秒重畫一次，也不和顯示器在同一張畫面上傳。最近兩張並排放在同一張貼圖，光逐點從前一張換到這一張，亮度不變；每一點仍只讀一次。第二張的位置在第一次轉彎時才配置（多 2 MB 繪圖記憶體）。
- 推力手柄沒有做，畫面上一直在慢車位置；實際推力看狀態列與 E/WD 的 N1（`runningText()`）。

## 記憶體與不繪製的時候

- 上傳後，網頁不再保留貼圖與固定頂點（`gpu-only.mjs`）。新模組不得在第一次繪製之後讀取它們；會改寫的頂點要標成 `DynamicDrawUsage`，就會保留。瀏覽器不能儲存檔案時，兩份都留著。
- 因此繪圖環境遺失後不能就地恢復：`viewer.mjs` 以 `onRestored(true)` 通知，`app.mjs` 用儲存的檔案重建座艙。重建途中沒有 3D 畫面在聽，所以由 `graphics-watch.mjs` 回應遺失並在恢復後再試；它不回應，瀏覽器就永遠不還繪圖環境。
- 重建不得需要網路：匯入過的程式不再下載（`code.mjs`），清單留在 `download.mjs`（發現檔案是別的版本時全部重讀），其餘檔案要經 `openFile()`、`download()` 或 `fetchKept()` 存在瀏覽器；開啟座艙所需的檔案不要只用 `fetchBytes()`。例外有兩個：貼圖解碼器來自 CDN（`library-hosts.mjs` 記住有回應的來源），靠瀏覽器快取（一年有效）；材質細節的 worker 取不到程式時，改在頁面裡計算。
- 不要用 `needsUpdate` 改各向異性，那會重傳整張圖；用 `setAnisotropy()`。
- 沒有窗戶在畫面裡就不畫窗外。窗戶形狀寫在 `outlook-logic.mjs`；換座艙模型時要核對，寧可多畫也不可少畫。
- 會自己動的東西，只有在看得到而且動了至少半個像素時才要求重畫（`ambient-logic.mjs`）。新增會閃的燈，著色器與 `glow()` 要一起改。
- 幀率只計算連續繪製的畫面，停下來的時間不算；幀率測試每一幀都畫。

## 時間與倍率的規則

`runner.mjs` 整頁只有一個，也只有它可以讓時間前進。它不認識飛機的移動：步驟、限制與進行中的程序都由網頁交給它。

`time-control.mjs` 擁有它，並交給它一個步驟（`advance()`）、`timeLimits()` 與 `runningProcedures()`。`departure.mjs` 用 `carry()` 交給它移動的步驟、`needsFrames` 與 `isMoving`；飛機停著時只由計時器推進，下面第 1、3、4 點講畫面的部分只在移動時有作用。加了 `?depart` 時換成 `depart.mjs` 的步驟，仍是同一個 `runner`。由畫面推進時，網頁每 250 ms 才更新一次。

小倒數（`#timeBox`）的規則在 `waits-logic.mjs`，倍率的文字在 `time-view-logic.mjs`：

- 超過 10 秒的程序才出現，艙門與襟翼不出現。出現後留到那件事完成。沒有已知的時間就寫「進行中」，不估計。
- 平常只寫一件：使用者正在快轉等的，其次引導在等的（`nextStep().waits`），再來是最快好的；其餘是「＋1」。點開是全部的清單，每件有「等到完成」，下面是倍率。引擎啟動沒有「等到完成」。
- 「好了」由 `finishedText()` 看實際狀態決定，不是看它從清單消失。引導等的那件好了，小倒數柔和地亮三下，半分鐘後再亮一次，之後安靜地等使用者按「下一步」（class `leads-on`）；清單開著時會先收起。其他事好了只說 6 秒。系統設定「減少動態效果」時不閃，只換顏色和文字。
- 停在需要使用者的地方時是琥珀色的「要你處理」，清單裡寫缺什麼（`heldUp()`）。
- 平常在左下角、引導列上方；蓋住下一個要按的控制器時換到右邊（`giveWay()`）。
- 選了倍率時，不到一秒半就結束的事不出現，免得閃一下。介面隱藏時，只有時間不是照常速才留下；選取了控制器時，引導在等的也留下。
- 等待結束時不說「完成」：事情可能停在需要使用者的地方。`heldUp()` 說明缺什麼，例如貨艙門沒有電力；沒有新的話就保留剛才那一句。新的警告先說原因。
- 接著上次時，座艙準備好之前時間停住。選倍率、按「等到完成」或操作任何控制器都會讓它繼續。
- 新增會跑一段時間的程序：在 `procedures-logic.mjs` 列出，「去看」的視角寫在 `look-hints-logic.mjs`，引導的那一步加上 `waits`，限制加在 `timeLimits()`，並在 `LIMIT_TEXT` 寫一句理由。
- 選的倍率不存檔。重新開啟、重設或接著上次，都從 ×1 開始。
- 語音永遠照常速，說話時時間回到 ×1，並且記得原來的選擇；時間加快時，隨機對話不會自己開始。APU 的聲音跟著倍率（`audio.setSpeed()`）。從機外看著車輛開動時最快 ×4，`ground-shown-logic.mjs` 由每次報告量出快慢，讓車輛平順地動。

規則：

1. 每個畫面一開始呼叫 `runner.frame(動畫影格的時間戳)`，計時器每 250 ms 呼叫 `runner.tick(performance.now())`。`needsFrames(s)` 為真時由畫面推進，否則由計時器推進；另一個呼叫不會讓時間前進，所以不會重複計算。
2. 時鐘欠的是真實時間。在某一步裡改倍率，下一個 0.01 秒就生效。倍率只改變步數，不改變每一步，所以任何倍率的結果都相同。
3. 移動時沒有畫面，飛機就停住，之後也不補。停著時最多補 120 秒，而且只用 ×1 補；補到飛機開始移動就停。
4. 倍率取使用者的選擇與所有限制中最小的一個。停著時的限制在 `parkedLimits()`，移動時的由 `departure-time-logic.mjs` 提供，網頁用它的 `timeLimits()` 就包含兩者。只有 `isMoving(s)` 為真（飛機真的有速度）時，倍率才平順地變化；停著時一律立刻生效，即使 `needsFrames(s)` 已經為真，否則後推會以先前的高倍率開始。
5. 新出現的狀況（`alertsOf()`）會立刻回到 ×1，使用者的選擇也變成 ×1；一直存在的狀況不會。新增狀況只在 `alerts-logic.mjs` 的表加一列。
6. 「等到完成」需要的清單是 `[{id, text, left, share}]`：固定名稱、一句話、剩下幾秒、完成多少（0 到 1）；不知道就寫 `null`。在等使用者動作的程序不可列入，等待才會在那裡結束。
7. 在座艙按下控制器或網頁被隱藏時，呼叫 `endWait(runner.time)`。更換整個狀態或把飛機放到別處之後，呼叫 `runner.jumped()`。`resume()` 與 `jumped()` 之後的第一次呼叫只記下時間，之前的都不補；所以停著的飛機在網頁被隱藏時不要 `pause()`，才會補到 120 秒。

## 重建素材

工具版本寫在各腳本開頭。共用的環境變數有三個：`A320_TOOLS`（含 `node_modules` 的目錄）、`KTX_BIN`（`ktx` 執行檔）、`A320_CACHE`（可保留的暫存目錄，讓長時間的計算可以接續）。

`node scripts/rebuild-models.mjs` 會依正確順序執行座艙與機外模型的全部腳本，並更新 `scripts/verify-assets.sh` 的雜湊。加上 `cockpit`、`outside` 或 `hashes` 就只做那一部分。提交前一定要先看差異和截圖。單獨的腳本如下：

| 素材 | 指令 | 何時需要 |
| --- | --- | --- |
| `flightgear-source.tar.gz`、`cockpit.glb` | `node scripts/clean-sources.mjs 上游的壓縮檔` | 幾乎不需要：從上游的檔案去掉授權或來源有疑問的項目，換上自繪的卡片（`draw-checklist.mjs`）。之後要重做座艙與機外模型，並手動更新 `verify-assets.sh` 的兩個雜湊 |
| `cockpit.opt.glb`、`cockpit.opt.json` | `node scripts/optimize-assets.mjs` | 新增控制器或改變登記表順序 |
| `cockpit.surface.*` | `node scripts/bake-surface.mjs` | 上一項的雜湊改變之後，一定要接著做；控制器多了位置或改變轉角時也要，因為陰影是依各個位置算的（測試不會提醒） |
| `surface-detail.*` | `node scripts/build-surface-detail.mjs` | 改變材質細節 |
| `public/assets/aircraft/*` | `node scripts/build-aircraft.mjs` | 改變 `aircraft-parts.mjs`、`access-parts.mjs`、`service-parts.mjs`、`aircraft-fit.mjs`、`aircraft-lamps.mjs` 的編號、塗裝或 `scripts/aircraft/`；`aircraft-gear.mjs`、`aircraft-linkage-logic.mjs`、行程表改變時也要；首次約 10 分鐘，中斷後可接續 |
| `src/lamp-sight-data.mjs` | `node scripts/bake-lamp-sight.mjs`（約半分鐘，只需要 meshoptimizer） | 重做 `aircraft.glb` 之後，或改變 `aircraft-stars-logic.mjs` 的燈位；測試會提醒 |
| `public/assets/ground/*` | `node scripts/build-ground.mjs` | 改變車輛、人員外形或姿勢 |
| `public/assets/rcss/*` | `node scripts/build-terrain.mjs` | 改變窗外場景或市區示意圖；`--only city` 只做市區，`--only atlas` 只做機場與停放飛機的貼圖。上游底圖上的真實公司名稱寫在 `scripts/aircraft/marks.mjs`，建置時塗掉，換底圖時要重新找一遍。`ground-color` 與 `apron` 存的是除以 `CONCRETE_TINT` 的顏色，著色器再乘回來。機場的位置分兩處：飛機與車輛會用到的在 `src/airport-logic.mjs`，只給畫面用的（建築、車道）在 `scripts/airport-plan.mjs`，網頁也要用的 2 號停機坪與圍籬在 `src/` 的兩個小檔；每一項都寫明來源。機場外的國道、街道、河岸與房屋高度在 `scripts/surroundings.mjs`，做成網格的部分在 `scripts/surroundings-mesh.mjs`；前者改變時，真實地面也要重做。停機坪的使用痕跡在 `scripts/apron-wear.mjs`，車輛停的位置讀 `src/ground-layout.mjs`；那裡的路線改了，就重做 `--only apron,ground` 並更新 `verify-assets.sh` 的雜湊 |
| `public/assets/sky/*` | `bash scripts/sky/build.sh`；只改顏色與亮度（`scripts/sky/skies.py`）時加 `tables` | 改變雲的形狀、天色或天氣種類；全部重做約 1–2 小時，中斷後可接續 |
| `public/scenery/taiwan/*` | `node scripts/build-land.mjs --moi 資料夾`（見下方） | 改變真實地面或它的高度來源 |
| `public/vendor/three-*/` | `node scripts/build-three.mjs three-版本.tgz`（terser） | 更新 three.js。版本、雜湊與匯入表在 `build-three.mjs`、`library-hosts.mjs`、`index.html`、`verify-assets.sh`，`NOTICE.txt` 要重新核對；測試會提醒 |
| `public/audio/a320/*` | `bash scripts/build-audio.sh` | 新增或調整音效；空調聲由 `scripts/synth-aircond.mjs` 計算，沒有錄音 |
| `public/audio/atc/*` | `node scripts/build-atc.mjs` | 改變塔台示範台詞。`--set tower` 是流程中的塔台，`--set crew` 是機組、座艙長與耳機員 |
| `public/audio/chatter/*` | `node scripts/build-chatter.mjs` | 改變隨機對話或機組廣播；念法寫在 `scripts/chatter-speech.mjs`。`--only` 可只重做一段 |

座艙、飛機與地勤的 GLB 由 `scripts/glb.mjs` 寫成，外形資料比一般 GLB 小一半以上，但一般的檢視程式打不開。需要一般檔案時，用 `src/ktx2-logic.mjs` 的 `unpackGlb()` 還原，內容逐位元相同；格式說明在 `src/model-pack-logic.mjs` 開頭。圖片由 `scripts/pictures.mjs` 編碼，`scripts/repeat-blocks.mjs` 讓看起來一樣的區塊重複使用，下載量變小，顯示記憶體不變。每張圖的損失設定寫在 `optimize-assets.mjs` 的 `TEXTURE_LOSS` 與 `build-aircraft.mjs` 的 `LOSS`；印刷文字所在的圖調高以前，要先放大比對。`fd_glare` 的透明度就是印刷線框與文字的形狀，重複區塊會讓直線邊緣出現鋸齒，因此不套用。全平的塗裝區域會有 1 到 3 階的細微重複紋路，目前被材質的顆粒蓋住；日後減弱顆粒時要重新檢查。

真實地面需要內政部的原始檔，儲存庫裡沒有。從 https://data.gov.tw/dataset/178729 的清單下載「分幅_臺北市20MDEM(2026)」、「分幅_新北市20MDEM(2026)」、「分幅_基隆市20MDEM(2026)」（名稱含 20MDEM 的才是地面高程），全部解壓縮到同一個資料夾，再以 `--moi` 指定。基隆市的壓縮檔混有其他縣市的圖幅，建置只取 `taiwan.json` 所列圖號的 421 幅，並核對幅數與內容的 SHA-256，不符就停止。相同的輸入每次都產生逐位元組相同的檔案。之後要更新 `scripts/verify-assets.sh` 裡 `index.json` 與 `NOTICE.txt` 的雜湊。

`cockpit.surface` 記錄了它所屬模型的雜湊。兩者不符時，網頁會退回沒有烘焙陰影的外觀並在主控台警告，不會套用錯誤的資料。

文件截圖用 `node scripts/take-screenshots.mjs` 重拍，需要先啟動網站，環境與瀏覽器測試相同。加上 `share` 會重拍分享連結時的預覽圖 `public/share/preview.jpg`（1200×630，上限 150 KB，網頁本身不載入）。

主畫面圖示的原圖是自繪的 `public/icons/icon.svg`；改過之後執行 `node scripts/build-icons.mjs` 重新產生各尺寸。`public/manifest.webmanifest` 讓手機可以把網站加到主畫面，打開時是全螢幕，沒有手機的狀態列。以前加的圖示可能還記得舊設定，所以從圖示打開時第一下點畫面會自動進全螢幕（`fullscreen.mjs`，只在 Android；使用者按「全螢幕」離開之後就不再自動進）。iPhone 不支援，狀態列會留著。目前沒有離線功能。

## 測試

```bash
for file in src/*.mjs; do node --check "$file"; done
node --test tests/*.test.mjs
bash scripts/verify-assets.sh
# 以下需要 Playwright，並在 127.0.0.1:8000 提供網站
node tests/browser-smoke.mjs
SMOKE_LAYOUT=desktop SMOKE_SHARD=1/4 node tests/browser-controls.mjs   # 點每一個控制器
node tests/browser-touch.mjs                                            # 真正的觸控：滑動、捲動、兩指、引導列、各頁是否放得下、手機版面的規則
SMOKE_LAYOUT=phone node tests/browser-story.mjs                         # 從冷艙到兩具引擎運轉再停車，以及常見錯誤
SMOKE_LAYOUT=phone node tests/browser-outside.mjs                       # 機外視角、部件名稱、下載失敗；SMOKE_PARTS=views 或 walk（繞機）只跑一半
node tests/browser-time.mjs                                             # 小倒數：放得下、按得到、倍率與限制
SMOKE_LAYOUT=phone node tests/browser-keep.mjs                          # 接著上次、起點、返回鍵、螢幕亮著、長時間幀率測試
SMOKE_LAYOUT=phone node tests/browser-chatter.mjs                       # 隨機對話與機組廣播
SMOKE_LAYOUT=phone node tests/browser-screens.mjs                       # 小型顯示窗與平板
SMOKE_LAYOUT=landscape node tests/browser-hands.mjs                     # 看四周不誤觸、太擠先拉近、操作列、靜止時不重畫
node tests/browser-sound.mjs                                            # 音量、破音、準備時間；接著上次、隱藏網頁與顯示卡重設之後的聲音
SMOKE_LAYOUT=phone node tests/browser-lean.mjs                          # 不需要時不繪製、放掉與補回大圖、顯示卡重設
node tests/browser-haze.mjs                                             # 熱浪：APU 啟動後出現，減少動態與座艙內沒有，GPU 中斷後恢復
node tests/browser-land.mjs                                             # 真實地面：檔案、起飛到 3,000 ft 沒有洞、失敗時的退路
SMOKE_LAYOUT=phone node tests/browser-depart.mjs                        # 離場列帶使用者走完各段；移動中的座艙。SMOKE_PARTS=way,said,crew,lead,switch,hand（手動滑行）
```

- `SMOKE_LAYOUT` 是 `desktop`、`phone` 或 `landscape`（手機橫向）；`SMOKE_SHARD=1/4` 只做四分之一，讓每次執行約一到兩分鐘；`SMOKE_PARTS` 可只跑其中一段。
- `SMOKE_FRAME_MS=250` 讓每張畫面至少花 250 毫秒，和忙碌的檢查機一樣慢。改了操作或動畫的測試，平常速度和這個都要跑一次。畫面還在轉的時候按下去只會停住畫面，所以按之前用 `browser-kit.mjs` 的 `arrived()` 等它轉到位，不要等固定時間。
- 瀏覽器測試在 CI 使用軟體繪圖，只能證明功能正確，**不能**代表手機幀率。
- `tests/browser-kit.mjs` 會收集頁面錯誤、被拒絕的著色器、WebGL 錯誤與「載入失敗」的警告；任何一項都讓測試失敗。故意中斷下載的測試，要自己說明預期的那一筆。
