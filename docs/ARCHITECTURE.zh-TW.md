# 程式架構與維護指南

這份文件給要修改本專案的人。它說明每個模組負責什麼、資料往哪裡流，以及新增常見項目要改哪些檔案。操作方式請看[操作說明書](MANUAL.zh-TW.md)，數值來源請看[參考資料](REFERENCES.zh-TW.md)。

## 資料流

資料只往一個方向走：

```
點擊 3D 控制器／面板按鈕
        │  act(id, direction)                    src/app.mjs
        ▼
控制器登記表的 operate(state) ──► 系統規則        src/controls-*.mjs、src/*-logic.mjs
        │  advance(state, seconds) 每 250 ms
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

- `download.mjs` 只有一個佇列。次序在 `download-logic.mjs` 的 `PRIORITY`：程式、開啟座艙所需、使用者剛要求的（機外視角、塔台示範）、最粗的地面、窗外場景與音效、機外才看得到的停機坪近景、清晰圖片、其餘。它負責重試、續傳、雜湊與瀏覽器儲存。
- `code.mjs` 的 `PARTS` 列出每一批程式檔。匯入前先下載完，失敗才有機會重試。只有機外才用到的模組放在 `outside`，不會拖慢座艙；隨機對話放在 `chatter`，等其他檔案都到了才開始。`tests/code.test.mjs` 會核對清單。
- 圖片先小後大由 `small-pictures.mjs` 與 `textures.mjs` 處理。機外的飛機與地勤整份下載，因為使用者正在等。
- 每一部分以 `progress.start()`、`done()`、`fail(…, 重試函式)` 回報。左上角的狀態列與「診斷」清單都由 `loading.mjs` 依此顯示；新增一部分時，在 `progress-logic.mjs` 的 `LABELS` 加名稱即可。重試函式收到 `true` 表示網路恢復後的自動重試：只能補下載，不能換視角。
- 使用者想看的機外視角只記在 `app.mjs` 的 `wish`。下載中斷、3D 畫面重建、GPU 中斷或換新網頁之後，都從那裡接著做；選座艙視角或確定失敗才會清除。
- 真實地面（`public/scenery/taiwan/*.land`）依眼睛的位置決定要抓哪些檔。清單、背景程式或最粗的一層失敗時，`environment.mjs` 改用三張舊的全景圖，並列出原因與「重試」；細的檔案失敗時，粗的地面留著。地面已啟動過（`land.started`），「重試」只補失敗的檔案；還沒啟動完成，則整個重新開始。
- 大小與雜湊寫在各素材的 JSON 清單，不寫進程式。內容與清單不符時，清單會略過瀏覽器快取重讀一次；網站在下載途中更新，靠這一步就能恢復。

三條規則：

1. 只有 `operate()`、`selectPosition()`、`adjustFcu()`、`requestService()`、`operateDoor()`、`operateTablet()`、`advance()` 可以改變狀態，而且都經過 `app.mjs` 的 `change()`。
2. 畫面、聲音和燈號只讀取狀態，不保存自己的一份。
3. 選定的目標（例如 FCU 高度）和實際狀態分開存放，畫面不得把前者畫成後者。

`*-logic.mjs`、`controls*.mjs`、`sim.mjs` 不使用 three.js 和 DOM，所以能直接用 Node 測試。依賴方向是「規則 → 控制器表 → 登記表 → 模擬器與介面」，不可反向，否則會形成循環引用。

### 天空

- 雲與天色是事先慢慢算好的，手機只查圖，不在每個像素裡走進雲中。做法：`scripts/sky/` 產生自創的雲層，算出三張灰階圖（透過多少天空、陽光、天光），再依太陽高度算出五張 64×64 的顏色表。同一片雲因此能用在一天裡的不同時刻，顏色與亮度由表決定。
- 每種天氣的雲量、雲種與雲底只寫在 `sky-logic.mjs` 的 `PRESETS`；畫面、光和 ATIS 的文字都從這裡來。時刻只改變光與顏色，不換雲。改了雲量或雲底，要重新錄製通播（`scripts/build-atc.mjs --only`），測試會擋下不一致。
- 每片雲有三組光：從下方（太陽低於 2.6°）、從側面、從高處（14° 以上），由 `lightFor` 選擇；檔案寫在 `public/assets/sky/sky.json`。疏雲與多雲的前面另有一層低處的小雲。
- 圖是圓的：正中央是天頂，圓周是地平線，所以頭頂不會擠成一點，也沒有接縫。
- 場景的光也來自同一份表：霧與遠山的顏色、天光與陽光的色調、玻璃與水面的反射。太陽高時亮度沿用 `environment-logic.mjs` 的計算；太陽低時，天空的圖顯影得比較亮，地面、座艙與窗燈的亮度跟著它走。
- 天空的著色器直接輸出最後的顏色，不經過 three.js 的色調映射。其他物件仍用 ACES，所以表裡另有一份換算過的顏色給它們用；改曝光時兩邊要一起看。
- 先用小圖，再換清晰圖；換天氣或時刻時交叉淡入（使用者選的 3 秒、時間自然經過的 60 秒、減少動態效果時 1.2 秒）。一次最多留兩片雲。
- 飄動：雲跟著風走，走到一片圖的盡頭之前，換成同一片雲的鏡像。風向與風速在 `CLOUD_WIND`。
- 離地飛行：雲底以下改用可以重複的雲塊（每塊 25.6 公里），進雲時眼前變白，出雲後從上方看同一片雲。前方那層低處的小雲只適合從地面看，爬升時會淡出。網頁還沒有飛行，目前只有測試會走到這裡。
- 只畫一個方塊。需要月亮、淡入或雲塊時，才換成對應的著色器；沒有用到的功能不花時間。

### 真實地面

- 開關只有一個：`environment.mjs` 的 `REAL_GROUND`。設為 `false` 就完全回到舊的全景圖。
- 高度的來源也只有一個設定：`scripts/land/taiwan.json` 的 `"heights"`。`"moi"` 是內政部 20 公尺 DTM，圖幅沒有涵蓋的地方自動用 SRTM，在圖幅邊緣約 400 公尺內漸變；`"srtm"` 則全部用 SRTM。署名、範圍與使用的檔案由建置寫進 `NOTICE.txt` 與 `index.json`。
- 座標：`land.mjs` 只知道「世界某一點在區域的哪裡、哪個方向是東」，由 `stand-logic.mjs` 提供。改用機場座標時，只換這個函式。
- 選塊由 `land-tiles-logic.mjs` 決定。網格疏密依畫面上的誤差選，三角形總數有上限。新塊以 0.5 秒的交錯網點淡入，舊塊在那之後才能釋放，所以檔案晚到也不會有洞。眼睛只要離開上次選塊的位置就重選，不論是飛過去或跳過去。
- 繪圖記憶體固定放 160 塊，三種畫質相同，切換時地面不會消失。次序是：現在要用的、正在淡出的、20 到 60 秒後要用的；放不下時，後者只先下載檔案。現在要用的也放不下時，切換距離自動縮短（起飛到 3,000 ft 的計算最多縮短 12%）。
- 最粗的一個檔（0.53 MB）排在其他窗外素材之前。它失敗時才改用全景圖；其他檔失敗只影響清晰度。
- 解開的塊只留 32 塊備用，其餘用到時再從已下載的檔案解開。
- 繪製次數：地面依三種網格各 1 次，海面 1 次；淡入的半秒內地面最多加倍。
- 機場自己的圖只在離地 60 公尺以下顯示，那張圖是為地面高度的眼睛做的。再高就由地面的著色器畫出 10/28 跑道與標線：位置、長寬是公布值，標線是示意；滑行道、機坪與跑道號碼還沒有。
- 市區的樓房仍是 `city-*.ktx2` 預先算好的示意圖，只有在停機位附近正確，離開 90–420 公尺之間淡出。之後只有平面的街區圖樣，低空（約 1,000 ft 以下）看起來仍然太平。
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
| 每個像素讀圖，陸地 | 白天 5 次、夜間 5 次、晨昏 6 次 | 最多 6 次 | 數程式 |
| 每個像素讀圖，水面 | 5 次；岸邊同時有兩者的像素最多 10 次 | 最多 6 次 | 數程式 |

**都沒有在手機上量過。** 真實地面預設開啟是為了讓真機可以量；幀率與發熱要用內建的幀率測試確認，不合格就先改省電的倍數，再不行就關掉 `REAL_GROUND`。

## 模組

| 模組 | 用途 |
| --- | --- |
| `app.mjs` | 啟動與串接；`change()` 是狀態變更的唯一入口 |
| `sim.mjs` | 初始狀態、`operate`、`advance`、狀態摘要 |
| `electrical-logic.mjs`、`apu-logic.mjs`、`bleed-logic.mjs`、`engine-logic.mjs` | 電力、APU、引氣、引擎的規則 |
| `hydraulic-logic.mjs`、`flight-controls-logic.mjs`、`fuel-logic.mjs`、`doors-logic.mjs` | 液壓、襟翼與擾流板、燃油、艙門的規則 |
| `inertial-logic.mjs` | 三組 ADIRS 旋鈕的位置，以及各位置提供哪些資料 |
| `lighting-logic.mjs`、`exterior-lights-logic.mjs`、`fcu-logic.mjs` | 座艙燈光、外部燈光與雨刷、FCU 目標值的規則 |
| `rates-logic.mjs` | 隨時間變化的共用算式 |
| `timing-logic.mjs` | 真實時間表：每個飛機與地勤時間的數值、單位、可信度與來源代號；慣導對準的緯度算式。**尚未接到模擬器** |
| `inertial-cycle-logic.mjs`、`apu-cycle-logic.mjs`、`system-timer-logic.mjs` | 依真實時間推進的慣導、APU、通電自檢與引擎暖機，含已完成比例與剩餘秒數。**尚未接到模擬器**，接上前模擬器仍用舊的短時間 |
| `controls.mjs` | 控制器登記表與查詢函式 |
| `controls-power.mjs`、`controls-engine.mjs`、`controls-hydraulic.mjs`、`controls-fuel.mjs` | 電力與引氣、引擎、液壓、燃油控制器的資料 |
| `controls-flight.mjs`、`controls-lights.mjs`、`controls-exterior-lights.mjs`、`controls-ecam.mjs` | FCU 與手柄、座艙燈光、外部燈光、ECAM 按鍵的資料 |
| `controls-kit.mjs` | 控制器資料共用的動作與燈號寫法 |
| `control-panel.mjs`、`panel-shapes-logic.mjs` | 依登記表產生手機的「系統」面板；每種控制器的外形、位置名稱的擺放 |
| `ui.mjs`、`guide.mjs` | 介面元件；燈號文字與逐步引導的步驟表 |
| `start-checks-logic.mjs` | 啟動引擎的條件表；操作訊息與逐步引導共用同一份 |
| `views.mjs`、`views-outside.mjs` | 機內視角表與鏡頭移動；機外視角表 |
| `viewer.mjs`、`performance.mjs` | 渲染生命週期；畫質分級、幀率與幀率測試 |
| `viewer-camera.mjs`、`viewer-light.mjs`、`viewer-surfaces.mjs`、`viewer-outside.mjs` | 機內與機外鏡頭、換視角的過程；座艙燈光；座艙材質的載入；機外視角的載入與切換 |
| `look-logic.mjs`、`look.mjs` | 座艙內轉頭與縮放的計算；把滑鼠與手勢接上去 |
| `interaction.mjs` | 判斷點到哪個部件 |
| `feedback-logic.mjs`、`feedback.mjs` | 控制器角度與燈號的計算；套用到 3D 模型 |
| `displays-logic.mjs`、`displays.mjs` | 每個顯示器的內容與重畫條件，PFD、ND、MCDU；畫布與貼圖 |
| `displays-ewd-logic.mjs`、`displays-sd-logic.mjs` | 引擎與警告顯示；系統顯示的選頁與外框 |
| `displays-sd-power-logic.mjs`、`displays-sd-engine-logic.mjs`、`displays-sd-aircraft-logic.mjs` | 系統顯示的各頁 |
| `displays-pen-logic.mjs` | 顯示畫面共用的顏色、筆畫字、儀表、活門與泵 |
| `screens-logic.mjs` | 小型顯示窗的登記表、重畫條件與點擊後的說明 |
| `screen-isis-logic.mjs`、`screen-clock-logic.mjs`、`screen-battery-logic.mjs`、`screen-unbuilt-logic.mjs` | 備用儀表；時鐘；電池電壓；尚未實作而只寫明「未實作」的窗 |
| `standby-logic.mjs` | 備用儀表初始化的規則 |
| `tablet-logic.mjs`、`tablet-kit-logic.mjs`、`tablet-rules-logic.mjs` | 平板的分頁登記表；版面與可點的範圍；開關與換頁的規則 |
| `tablet-checklist-logic.mjs`、`tablet-ground-logic.mjs`、`tablet-about-logic.mjs` | 平板的檢查單、地勤、關於三頁 |
| `glass-logic.mjs`、`glass.mjs`、`viewer-screens.mjs` | 薄面的幾何、圖片排列與點擊位置；合成一次繪製的薄面；把小窗與平板放進座艙 |
| `panel-names-logic.mjs` | 主要顯示器與沒有功能的按鍵，點到時說什麼 |
| `materials-logic.mjs`、`materials.mjs` | 座艙材質的規則；套用到模型 |
| `sun-lid-logic.mjs` | 只給日光計算看的遮板，補上模型沒有封起來的地方 |
| `environment-logic.mjs`、`environment.mjs`、`environment-shaders.mjs` | 太陽、天氣等計算；窗外場景；它的著色器 |
| `sky-logic.mjs`、`sky.mjs`、`sky-shaders.mjs`、`sky-shapes.mjs` | 天空：每種天氣的雲量、雲種與雲底（通播的文字也由此而來）、哪個時刻用哪一組光、顏色表的混合、風；下載、替換與繪製；它的著色器；畫天空用的形狀 |
| `region-logic.mjs`、`ground-height-logic.mjs` | 經緯度、區域公尺與機場公尺之間的換算，地球曲率；某一點的地面高度，機場內只用公布的標高 |
| `land-tiles-logic.mjs`、`land-pack-logic.mjs`、`land-code-logic.mjs` | 真實地面：要畫、要抓、可釋放哪些塊；讀取塊檔並拒絕損壞的檔案；高度與類別的壓縮 |
| `land-surface-logic.mjs`、`land-detail-logic.mjs` | 在背景執行：每塊的網格高度、簡化誤差、坡向與地表比例；近處的樹冠、屋頂、街道與路燈圖樣 |
| `land-mesh-logic.mjs` | 地面與海面的網格（含塊邊的裙邊）、各畫質的上限、可留在繪圖記憶體的塊數 |
| `land.mjs`、`land-shaders.mjs`、`stand-logic.mjs` | 繪製地面、海面與河面，管理它們的繪圖記憶體；著色器；停機位在區域座標中的位置與方向 |
| `land-store.mjs` | 經共用的下載取得地面塊檔，在背景解開後交出；不決定抓什麼，也不繪製 |
| `outside.mjs`、`outside-logic.mjs` | 機外場景的組合；機外鏡頭可到達的範圍 |
| `outside-material.mjs`、`outside-shadow.mjs`、`environment-outside.mjs` | 機外物件共用的材質；即時陰影；飛機周圍的機坪與光線 |
| `download-logic.mjs`、`download.mjs`、`store.mjs` | 分段下載與重試的計算；有大小、雜湊與逾時檢查的下載；把收到的段落存在瀏覽器 |
| `code.mjs` | 每一批程式檔的清單；先下載、可重試，再匯入 |
| `cockpit-model.mjs`、`small-pictures.mjs` | 座艙模型的下載次序；先取小圖、之後換清晰圖的切法 |
| `ktx2-logic.mjs`、`model-pack-logic.mjs`、`textures.mjs` | 圖片檔與模型檔的結構；把壓縮的外形還原成一般 GLB；解碼、上傳與換成清晰圖片，也負責讀入 GLB |
| `progress-logic.mjs`、`loading.mjs` | 每一部分的進度、失敗原因與文字；載入畫面、狀態列與診斷清單 |
| `aircraft-parts.mjs`、`aircraft-fit.mjs`、`aircraft-names.mjs`、`aircraft-lamps.mjs` | 機外活動部件表；把上游模型移到公布的尺寸；固定部件的名稱與說明；燈具表 |
| `aircraft-moves-logic.mjs`、`aircraft-gear.mjs`、`aircraft-linkage-logic.mjs` | 每個動作的行程、來源與輸入 `state.airframe`；起落架與艙門；撐桿、連桿與致動器的幾何 |
| `aircraft-logic.mjs`、`aircraft.mjs`、`aircraft-lights.mjs` | 活動部件的動作計算；繪製飛機；燈具的光暈與照明 |
| `ground-services.mjs`、`ground-logic.mjs`、`ground-layout.mjs` | 地勤服務表；服務流程的規則；車輛位置與危險區 |
| `ground-crew-logic.mjs`、`ground-path-logic.mjs`、`ground-shown-logic.mjs` | 人員的位置與姿勢；行進路線；兩次狀態更新之間的補間 |
| `ground.mjs`、`ground-vehicles.mjs`、`ground-people.mjs`、`ground-lines.mjs`、`ground-cables.mjs`、`ground-pick.mjs` | 繪製地勤；車輛；人員；管線與地面陰影；管線走向；點選 |
| `ground-panel-logic.mjs`、`ground-panel.mjs` | 地勤面板的文字；面板按鈕 |
| `audio.mjs`、`audio-samples.mjs`、`audio-synth.mjs` | 播放音效；錄音表與音量規則；合成音 |
| `speech-logic.mjs`、`speech-player.mjs`、`subtitle.mjs` | 回覆前要等多久；依序播放語音、字幕與等待，全頁只有一個；字幕框 |
| `atc.mjs` | 塔台示範的腳本 |
| `chatter-logic.mjs`、`chatter.mjs` | 隨機對話與機組廣播：何時可以來、選哪一段、何時要停；選項、說明卡與播放 |
| `chatter-scripts.mjs`、`chatter-radio.mjs`、`chatter-cabin.mjs` | 角色、標示與全部段落；報導引述的真實通話；自撰的機組廣播 |
| `airport-logic.mjs`、`aircraft-size-logic.mjs`、`tow-route-logic.mjs` | 松山的位置表；飛機尺寸與轉彎半徑；拖車路線與速度上限（網頁尚未使用） |
| `motion-logic.mjs`、`clock-logic.mjs`、`departure-logic.mjs` | 飛機實際的位置與動作；固定步長的時鐘；從停機位到起飛的階段表（網頁尚未使用） |
| `flight-logic.mjs`、`air-logic.mjs`、`engine-power-logic.mjs`、`takeoff-speeds-logic.mjs`、`takeoff-program-logic.mjs` | 起飛的受力；大氣；慢車以上的引擎；重量與速度；示範如何操作與喊話（網頁尚未使用） |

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
   | `sound` | `audio.mjs` 的 `SAMPLES` 名稱 |
   | `motion` | 按鍵用 `controls-kit.mjs` 的 `overheadButton()` 或 `glareshieldButton()`，選擇目標值的旋鈕用 `encoder()`，推不動的手柄用 `immovable()`；有段位的控制器由下面的 `multiPosition()` 產生 |
   | `group`、`panelLabel` | 手機面板的分頁和短名稱；省略 `group` 就只能在 3D 操作 |
   | `place` | `[列, 欄]`，控制器在分頁底板上的格子，共三欄。登記表的順序和駕駛艙的左右次序不同時才需要；同一分頁要嘛全部寫，要嘛全部不寫 |
   | `legend(state)`、`stateText(state)` | 按鍵的燈號（只有按鍵有燈）；白話狀態 |
   | `lamps` | `{燈號部件: state => 是否亮起}` |
   | `active(state)`、`releasedBySystem(state)` | 按鍵是否按入；是否由系統自動彈出 |
   | `positions`、`position(state)`、`select(state, index)` | 有固定段位的控制器，包括只有開和關的。用 `multiPosition()` 或 `twoPosition()` 產生，並寫明 `kind`（種類）與 `stops`（每個位置在 3D 模型中的角度） |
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
| `button` | 按鍵 | 方形按鍵與燈號；沒亮就是黑的。`overheadButton({cover: true})` 表示真機有護蓋 |
| `knob` | 有固定位置的旋鈕 | 圓旋鈕，指標轉到 3D 模型的角度，位置名稱在周圍 |
| `handle` | 轉動的拉柄（停機煞車） | 同上，換成拉柄的外形 |
| `dimmer` | 亮度旋鈕，有兩個止點 | 旋鈕、百分比、− 與 + |
| `encoder` | 可以一直轉、只選擇目標值的旋鈕 | 數字窗、旋鈕、− 與 + |
| `switch` | 兩段或三段的撥動開關 | 小撥桿，名稱在每個位置旁 |
| `lever` | 沿著槽移動的手柄 | 直槽與手柄，名稱在每個位置旁 |

- 位置的次序是固定的：旋鈕與拉柄依**順時針**列出，撥動開關與手柄由**前到後**列出。頂板的後方在上，操縱台的前方在上，面板才會和真機同方向。
- 點名稱直接到那個位置；點旋鈕或撥桿本身是下一個位置，到底就往回。
- 每個可點的元件都帶 `data-control`，名稱另有 `data-position`。要選到控制器本身，用 `[data-control="…"]:not([data-position])`，瀏覽器測試用 `browser-kit.mjs` 的 `controlIn()`。
- `tests/panel-shapes.test.mjs` 拿登記表和出貨的 3D 模型核對種類、方向與次序；新的 `kind` 必須同時有外形、觸覺回饋與說明。

`cockpit.opt.json` 裡轉軸的順序就是登記表的順序，調整順序也需要重建模型。

## 新增一個視角

**機內**：在 `src/views.mjs` 加一筆：位置 `p`、注視點 `t`（公尺；+x 向機尾、+y 向上、+z 向機長側）、垂直視角 `f`、需要看清楚文字時的最小水平視角 `across`（可省略；兩個數字，直向與橫向螢幕各一）、按鈕文字 `title`，以及選單位置 `area`。然後把 `area` 加進 `styles.css` 的 `.map`。按鈕會自動產生。

**機外**：在 `src/views-outside.mjs` 加一筆，另外要寫鏡頭離注視點的最近與最遠距離，以及窄螢幕上必須看得到的半徑 `radius`；`tall` 是直向螢幕專用的位置。`area` 加進 `styles.css` 的 `.map-outside`。`tests/outside.test.mjs` 會檢查鏡頭不會進入機身或地面。

## 新增機外活動部件或名稱

- 會動的部件：在 `src/aircraft-parts.mjs` 加一筆（上游物件名稱、轉軸、讀取狀態的函式、`name`、`text`），再重建機外模型。動作要跟隨**實際**狀態（例如 `state.flaps`），不可跟隨手柄。裝在另一個會動部件上時寫 `on`；兩端都接在別的部件上時（撐桿、致動器），用 `aircraft-linkage-logic.mjs` 算位置，另一端寫 `to`，測試會檢查全程沒有脫開。
- 行程、上下限與出處（或「示意」）寫在 `src/aircraft-moves-logic.mjs` 的 `MOVES`。不是公布值時一定要寫 `note`：部件在 `moves` 列出這個動作，點選後的說明就會帶上這一句，測試會檢查。
- 裝在起落架支柱上的艙門，在地面開著、收起後與蒙皮齊平，所以有兩個明暗值：貼圖裡是停機時的，`surface` 第四個位元組是關上時的，由 `doorsShut()` 切換。四周的蒙皮只烘焙一次，取艙門關上與打開兩者中較亮的。
- 不動的部件：在 `src/aircraft-names.mjs` 寫名稱與一句說明，不必重建。
- 外形尺寸：公布值與來源在 `scripts/aircraft/dimensions.mjs`，差超過容許值時建置會停止。修正寫在 `src/aircraft-fit.mjs`：模型的點、轉軸和燈具都經過同一個函式，才不會分開。改了之後，`ground-layout.mjs` 的引擎、輪擋與方塊、`outside-logic.mjs` 的機身外形也要對照。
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

1. 在 `src/ground-services.mjs` 加一筆：`label`、`help`、各階段秒數 `seconds`、訊息 `texts`、會擋住哪具引擎 `blocks`，以及需要的條件。面板按鈕會自動產生。
2. 在 `src/ground-layout.mjs` 寫車輛停放點、行進路線與使用的外形 `model`。服務會用到艙門時，在服務表寫 `door`：艙門就由服務負責，作業中不能從面板關上。`tests/ground.test.mjs` 會檢查車輛不碰到飛機、不停在危險區。
3. 需要人員時，加到 `src/ground-crew-logic.mjs`；需要新的車型時，加到 `scripts/ground/vehicles.mjs`（會升到艙門的在 `vehicles-at-doors.mjs`，共用零件在 `vehicle-kit.mjs`，姿勢在 `poses.mjs`）並重建地勤素材。

任何車輛到場或艙門打開，都會取消開車許可。這條規則在 `ground-logic.mjs`，新服務不必自己處理。

## 新增一種聲音

在 `src/audio-samples.mjs` 登記。錄音放進 `SAMPLES`，並在 `scripts/build-audio.sh` 加上來源與剪輯方式；合成音放進 `SYNTHESISED`，波形寫在 `audio-synth.mjs`。何時多大聲寫在 `ambientLevels()` 或 `audioEvents()`，可用 Node 測試。`audio.mjs` 只負責播放，通常不必改。

## 新增一個系統顯示頁

在合適的 `displays-sd-*-logic.mjs` 寫一個 `{fields, paint}`，並登記在 `displays-sd-logic.mjs` 的 `PAGES`。`fields` 是 `[名稱, 讀取函式]` 的清單：`paint` 只能使用這裡列出的值，這些值改變時才會重畫，因此不會漏畫。讀取函式每一幀都會執行，不可以建立物件或字串。要有按鍵時，再到 `controls-ecam.mjs` 加一筆。

## 小型顯示窗與平板

每個小窗、每一個平板分頁都是一個獨立的 `*-logic.mjs`，登記在一張表。把那一筆的 `on` 改成 `false` 就會關閉，其他的照常運作；兩台平板整個拿掉，則把 `tablet-rules-logic.mjs` 的 `TABLETS_ON` 改成 `false`。執行時某一個小窗出錯，只有它變暗；某一個分頁出錯，只有它寫「這一頁無法顯示」，其他分頁仍可點。兩者都會列在「診斷」。

- **小窗**：寫 `{id, on, name, size, places, lit, fields, paint, tell}`，登記在 `screens-logic.mjs` 的 `ALL_SCREENS`，欄位說明在該檔開頭。`fields` 和系統顯示頁相同：`paint` 只能用這裡列出的值。還沒有功能的窗寫在 `screen-unbuilt-logic.mjs`，不可顯示假數字。
- **平板分頁**：寫 `{id, on, title, parts, note, rows(state, part)}`，登記在 `tablet-logic.mjs` 的 `ALL_PAGES`。分頁只提供一列一列的資料，每部分最多五列；畫法與可點的範圍由 `tablet-kit-logic.mjs` 統一處理。列上的勾只能來自實際狀態；`go` 說明點下去要帶到哪個控制器、視角或地勤面板。
- **位置**：角點以公尺寫在表裡，順序是乘員看到的左上、右上、右下、左下。更換座艙模型後要重新核對。平板的兩個視角選在平板的列看起來水平的位置，畫面偏上，讓逐步引導蓋不到任何一列；`tests/tablet.test.mjs` 會檢查。在有 `across` 的視角，網頁加上 `is-reading`（`styles.css`）：字幕改到平板下方，訊息移開，橫向手機的狀態列改成直排；`tests/browser-screens.mjs` 用每一句字幕檢查。`tests/screens.test.mjs` 會檢查模型裡每一片螢幕玻璃都有人負責。

全部小窗合成一次繪製、共用一張 512×512 的圖（約 1.4 MB）；兩台平板也是一次繪製，開啟時 1024×768（約 4.2 MB，低畫質 768×576），關閉時 512×384。只有內容改變時才重畫。

## 新增一個系統

1. 建立 `src/<系統>-logic.mjs`：
   - 使用者動作寫成函式，修改狀態並回傳句子。
   - 隨時間變化的部分寫成 `advance…(state, seconds)`。
   - 失去電源等供應時的後果也寫在這裡，不要讓狀態停在半途。
2. 在 `sim.mjs` 的 `initialState()` 加欄位並註明單位，在 `step()` 呼叫它，並在 `needsTick()` 說明何時還在變化。
3. 每個常數都要註明公開來源；沒有來源就標「示意」。
4. 測試正常流程，也測試中途斷電、順序錯誤和長時間間隔。把「不可能出現的狀態」加進 `tests/sequences.test.mjs`：它會隨機操作所有控制器、艙門與地勤，並確認逐步引導總能走到兩具引擎運轉。`SEQUENCES=300 node --test tests/sequences.test.mjs` 可跑更久。

## 新增一段隨機對話或機組廣播

1. 真實通話寫在 `chatter-radio.mjs`：只收報導引述的原句，每一句都要在 `quotedIn` 寫明是哪幾篇；刪節標「（略）」，私人姓名不寫。報導取材自別家時，在它的 `sources` 補第三欄（那篇的代號或通訊社名稱），互相轉載的只算一個出處。只有一個出處的句子，畫面會自動標「證據較弱」，這時 `weak` 必填。
2. 機組廣播寫在 `chatter-cabin.mjs`，只播英文、附中文字幕。需要開著門或引擎停止才合理的，寫在 `needs`；座艙長的廣播是從開著的駕駛艙門傳進來，一律要 `engineOff`。
3. 數字、縮寫與念錯的字的念法寫在 `scripts/chatter-speech.mjs`，再執行 `node scripts/build-chatter.mjs --only 段落代號`。`NOTICE.txt` 會一併更新。
4. 每句的 `wait` 是回覆前的秒數範圍，播放時才抽出實際長度，不錄進聲音檔。
5. 新的警告音要加進 `chatter-logic.mjs` 的 `aircraftFacts()`，隨機對話才會讓開。飛機是否還在停機位，讀 `state.motion.phase`：不是 `parked` 就不播；沒有 `motion` 時一律當成停著。

## 真實時間的規則

`timing-logic.mjs` 是唯一的時間表，`inertial-cycle-logic.mjs`、`apu-cycle-logic.mjs`、`system-timer-logic.mjs` 依它推進。這些模組已有測試，但還沒有接到網頁，所以也不會下載。目前網頁用的是舊的時間。接上時：

1. `inertial-logic.mjs` 是網頁現在用的簡單規則（只看旋鈕，立即可用），`inertial-cycle-logic.mjs` 才有對準過程。接上後由後者提供資料，前者只留旋鈕位置與文字。`apu-logic.mjs` 與 `apu-cycle-logic.mjs` 也是同樣的關係。
2. 備用儀表已經用真實的 90 秒，寫在 `standby-logic.mjs` 的 `ISIS_INIT_SECONDS`，和 `TIMES.standbyTest` 相同；接上時改讀 `TIMES`，不可留兩份。
3. 平板檢查單、逐步引導與起飛前的條件目前只看旋鈕在不在 NAV，要一起改成等對準完成。

## 飛機移動的規則

這些模組已有測試，但還沒有接到網頁：沒有任何頁面程式匯入它們，所以也不會下載。接上時：

1. 在狀態加入 `motion: initialMotion()` 與 `departure: initialDeparture()`。只有 `motion-logic.mjs` 可以寫 `state.motion`；FCU 的目標值不得進入它。
2. 移動時由 `clock-logic.mjs` 的 `passFrame()` 推進時間：`motion` 步驟呼叫 `advanceMotion()`（回傳要喊的話），`system` 步驟呼叫 `advance()` 與 `advanceDeparture()`。寫法見 `tests/motion-kit.mjs`。同一時間不可再用原本每 250 ms 的計時。`timeStops()` 為真時（在空中結束）要暫停時鐘，否則引擎會繼續耗油；按「再起飛一次」或「回到停機位」後再放行。
3. `state.motion` 的 `u`、`v` 是兩組主輪中間的位置，座標定義在 `airport-logic.mjs`；`NOTES` 的三句說明要顯示給使用者。
4. 按下後推後，就不能再呼叫地勤車輛、接電源線或開門：先問 `standRefusal()`，有理由就停用並顯示理由。`onStand()` 不夠，因為等待許可與接拖車時它仍為真。規則本身也會把闖入的車輛請走，或讓拖車停下並由 `towStop()` 說明原因；`openNeeds()` 列出目前在等什麼。
5. `engine-logic.mjs` 的慢車會把 EGT 拉回 520 °C；`engine-power-logic.mjs` 沒有計算慢車以上的 EGT，顯示起飛推力前要先補上。
6. 路線表第一次使用時計算一次，請在按下按鈕前先呼叫 `towGoal()`。
7. 後推時啟動引擎：由拖車固定飛機，停留煞車必須放開。`start-checks-logic.mjs` 的停留煞車那一項要改成 `s.parkingBrake || heldByTractor(s)`，否則引導會要使用者設定煞車，拖車就停住。
8. 起飛示範中，停留煞車、減速板與襟翼手柄由示範程式操作（`HELD_CONTROLS`）。移動任何控制器前先問 `heldText()`，有文字就不移動並顯示它。規則每一步都會把這三項放回，所以畫面與動作不會不一致。ENG MASTER 不在其中：關掉它就是引擎失效。
9. 收起落架、拖車接上與脫離的秒數讀 `timing-logic.mjs` 的 `TIMES`。其他真實時間接上時也一樣，不可留兩份。
10. 慣導目前只看旋鈕在不在 NAV。`inertial-cycle-logic.mjs` 接上後，`departure-logic.mjs` 的 `irs` 要改成等對準完成；對準中移動飛機會重新開始對準。
11. 隨機對話已經會讀 `state.motion.phase`，離開停機位就不播。

## 重建素材

工具版本寫在各腳本開頭。共用的環境變數有三個：`A320_TOOLS`（含 `node_modules` 的目錄）、`KTX_BIN`（`ktx` 執行檔）、`A320_CACHE`（可保留的暫存目錄，讓長時間的計算可以接續）。

`node scripts/rebuild-models.mjs` 會依正確順序執行座艙與機外模型的全部腳本，並更新 `scripts/verify-assets.sh` 的雜湊。加上 `cockpit`、`outside` 或 `hashes` 就只做那一部分。提交前一定要先看差異和截圖。單獨的腳本如下：

| 素材 | 指令 | 何時需要 |
| --- | --- | --- |
| `cockpit.opt.glb`、`cockpit.opt.json` | `node scripts/optimize-assets.mjs` | 新增控制器或改變登記表順序 |
| `cockpit.surface.*` | `node scripts/bake-surface.mjs` | 上一項的雜湊改變之後，一定要接著做；控制器多了位置或改變轉角時也要，因為陰影是依各個位置算的（測試不會提醒） |
| `surface-detail.*` | `node scripts/build-surface-detail.mjs` | 改變材質細節 |
| `public/assets/aircraft/*` | `node scripts/build-aircraft.mjs` | 改變 `aircraft-parts.mjs`、`aircraft-fit.mjs`、`aircraft-lamps.mjs` 的編號、塗裝或 `scripts/aircraft/`；`aircraft-gear.mjs`、`aircraft-linkage-logic.mjs`、行程表改變時也要；首次約 10 分鐘，中斷後可接續 |
| `public/assets/ground/*` | `node scripts/build-ground.mjs` | 改變車輛、人員外形或姿勢 |
| `public/assets/rcss/*` | `node scripts/build-terrain.mjs` | 改變機場或市區示意圖；`--only city` 只做市區 |
| `public/assets/sky/*` | `bash scripts/sky/build.sh`；只改顏色與亮度（`scripts/sky/skies.py`）時加 `tables` | 改變雲的形狀、天色或天氣種類；全部重做約 1–2 小時，中斷後可接續 |
| `public/scenery/taiwan/*` | `node scripts/build-land.mjs --moi 資料夾`（見下方） | 改變真實地面或它的高度來源 |
| `public/audio/a320/*` | `bash scripts/build-audio.sh` | 新增或調整音效 |
| `public/audio/atc/*` | `node scripts/build-atc.mjs` | 改變塔台示範台詞 |
| `public/audio/chatter/*` | `node scripts/build-chatter.mjs` | 改變隨機對話或機組廣播；念法寫在 `scripts/chatter-speech.mjs`。`--only` 可只重做一段 |

座艙、飛機與地勤的 GLB 由 `scripts/glb.mjs` 寫成，外形資料比一般 GLB 小一半以上，但一般的檢視程式打不開。需要一般檔案時，用 `src/ktx2-logic.mjs` 的 `unpackGlb()` 還原，內容逐位元相同；格式說明在 `src/model-pack-logic.mjs` 開頭。圖片由 `scripts/pictures.mjs` 編碼，`scripts/repeat-blocks.mjs` 讓看起來一樣的區塊重複使用，下載量變小，顯示記憶體不變。每張圖的損失設定寫在 `optimize-assets.mjs` 的 `TEXTURE_LOSS` 與 `build-aircraft.mjs` 的 `LOSS`；印刷文字所在的圖調高以前，要先放大比對。`fd_glare` 的透明度就是印刷線框與文字的形狀，重複區塊會讓直線邊緣出現鋸齒，因此不套用。全平的塗裝區域會有 1 到 3 階的細微重複紋路，目前被材質的顆粒蓋住；日後減弱顆粒時要重新檢查。

真實地面需要內政部的原始檔，儲存庫裡沒有。從 https://data.gov.tw/dataset/178729 的清單下載「分幅_臺北市20MDEM(2026)」、「分幅_新北市20MDEM(2026)」、「分幅_基隆市20MDEM(2026)」（名稱含 20MDEM 的才是地面高程），全部解壓縮到同一個資料夾，再以 `--moi` 指定。基隆市的壓縮檔混有其他縣市的圖幅，建置只取 `taiwan.json` 所列圖號的 421 幅，並核對幅數與內容的 SHA-256，不符就停止。相同的輸入每次都產生逐位元組相同的檔案。之後要更新 `scripts/verify-assets.sh` 裡 `index.json` 與 `NOTICE.txt` 的雜湊。

`cockpit.surface` 記錄了它所屬模型的雜湊。兩者不符時，網頁會退回沒有烘焙陰影的外觀並在主控台警告，不會套用錯誤的資料。

文件截圖用 `node scripts/take-screenshots.mjs` 重拍，需要先啟動網站，環境與瀏覽器測試相同。

## 測試

```bash
for file in src/*.mjs; do node --check "$file"; done
node --test tests/*.test.mjs
bash scripts/verify-assets.sh
# 以下需要 Playwright，並在 127.0.0.1:8000 提供網站
node tests/browser-smoke.mjs
SMOKE_LAYOUT=desktop SMOKE_SHARD=1/4 node tests/browser-controls.mjs   # 點每一個控制器
SMOKE_LAYOUT=phone node tests/browser-story.mjs                         # 從冷艙到兩具引擎運轉再停車，以及常見錯誤
SMOKE_LAYOUT=phone node tests/browser-outside.mjs                       # 機外視角、部件名稱、下載失敗
SMOKE_LAYOUT=phone node tests/browser-chatter.mjs                       # 隨機對話與機組廣播
SMOKE_LAYOUT=phone node tests/browser-screens.mjs                       # 小型顯示窗與平板
node tests/browser-land.mjs                                             # 真實地面：檔案、起飛到 3,000 ft 沒有洞、失敗時的退路
```

- `SMOKE_LAYOUT` 是 `desktop` 或 `phone`；`SMOKE_SHARD=1/4` 只做四分之一，讓每次執行約一到兩分鐘；`SMOKE_PARTS` 可只跑其中一段。
- 瀏覽器測試在 CI 使用軟體繪圖，只能證明功能正確，**不能**代表手機幀率。
- `tests/browser-kit.mjs` 會收集頁面錯誤、被拒絕的著色器、WebGL 錯誤與「載入失敗」的警告；任何一項都讓測試失敗。故意中斷下載的測試，要自己說明預期的那一筆。
