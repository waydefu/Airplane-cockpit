# 程式架構與維護指南

這份文件給要修改本專案的人。它說明每個模組負責什麼、資料往哪裡流，以及新增常見項目要改哪些檔案。操作方式請看[操作說明書](MANUAL.zh-TW.md)，數值來源請看[參考資料](REFERENCES.zh-TW.md)。

## 資料流

資料只往一個方向走：

```
點擊或滑動 3D 控制器／面板按鈕
        │  act(id, direction)、turn(id, steps)     src/app.mjs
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
- 真實地面（`public/scenery/taiwan/*.land`）依眼睛的位置決定要抓哪些檔。清單或最粗的一層失敗時，`environment.mjs` 改用三張舊的全景圖，並列出原因與「重試」；細的檔案失敗時，粗的地面留著。
- 大小與雜湊寫在各素材的 JSON 清單，不寫進程式。內容與清單不符時，清單會略過瀏覽器快取重讀一次；網站在下載途中更新，靠這一步就能恢復。

三條規則：

1. 只有 `operate()`、`selectPosition()`、`turnControl()`、`adjustFcu()`、`requestService()`、`operateDoor()`、`operateTablet()`、`advance()` 可以改變狀態，而且都經過 `app.mjs` 的 `change()`。
2. 畫面、聲音和燈號只讀取狀態，不保存自己的一份。
3. 選定的目標（例如 FCU 高度）和實際狀態分開存放，畫面不得把前者畫成後者。

`*-logic.mjs`、`controls*.mjs`、`sim.mjs` 不使用 three.js 和 DOM，所以能直接用 Node 測試。依賴方向是「規則 → 控制器表 → 登記表 → 模擬器與介面」，不可反向，否則會形成循環引用。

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
| `control-panel.mjs`、`panel-shapes-logic.mjs` | 依登記表產生手機的「系統」面板；每種控制器的外形、位置名稱的擺放 |
| `ui.mjs`、`guide.mjs` | 介面元件；燈號文字與逐步引導的步驟表 |
| `start-checks-logic.mjs` | 啟動引擎的條件表；操作訊息與逐步引導共用同一份 |
| `views.mjs`、`views-outside.mjs` | 機內視角表與鏡頭移動；機外視角表 |
| `viewer.mjs`、`performance.mjs` | 渲染生命週期；畫質分級、幀率與幀率測試 |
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
| `tablet-checklist-logic.mjs`、`tablet-ground-logic.mjs`、`tablet-departure-logic.mjs`、`tablet-about-logic.mjs` | 平板的檢查單、地勤、離場、關於四頁 |
| `glass-logic.mjs`、`glass.mjs`、`viewer-screens.mjs` | 薄面的幾何、圖片排列與點擊位置；合成一次繪製的薄面；把小窗與平板放進座艙 |
| `panel-names-logic.mjs` | 主要顯示器與沒有功能的按鍵，點到時說什麼 |
| `materials-logic.mjs`、`materials.mjs` | 座艙材質的規則；套用到模型 |
| `sun-lid-logic.mjs` | 只給日光計算看的遮板，補上模型沒有封起來的地方 |
| `environment-logic.mjs`、`environment.mjs`、`environment-shaders.mjs` | 太陽、天氣等計算；窗外場景；它的著色器 |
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
| `audio.mjs`、`audio-samples.mjs`、`audio-items.mjs` | 播放音效；哪個控制器、哪個狀態用哪種聲音；每一種聲音現在與之前的做法，全在一張表 |
| `mix-logic.mjs`、`audio-mixer.mjs` | 混音的規則與數字：限幅、講話時讓開、機身悶音、距離與方向；依規則接出 Web Audio 節點 |
| `audio-prepare.mjs`、`audio-texture.mjs` | 逐一、分段準備聲音並記下耗時；把短錄音重新排列成長迴圈 |
| `flight-sounds-logic.mjs`、`flight-tones-logic.mjs`、`audio-flight.mjs` | 飛機移動時的聲音：每一層多大聲、多高、從哪裡來，什麼時候有接縫、起落架與觸地的單次聲；計算出來的波形（不必下載）；把狀態交給前兩者並記住上次聽到哪裡 |
| `audio-beds.mjs`、`audio-synth.mjs` | 合成音：引擎、氣流、電源車、雨、APU；風與遠處機坪 |
| `speech-logic.mjs`、`speech-player.mjs`、`subtitle.mjs` | 回覆前要等多久；依序播放語音、字幕與等待，全頁只有一個；字幕框 |
| `atc.mjs` | 塔台示範的腳本 |
| `chatter-logic.mjs`、`chatter.mjs` | 隨機對話與機組廣播：何時可以來、選哪一段、何時要停；選項、說明卡與播放 |
| `chatter-scripts.mjs`、`chatter-radio.mjs`、`chatter-cabin.mjs` | 角色、標示與全部段落；報導引述的真實通話；自撰的機組廣播 |
| `airport-logic.mjs`、`aircraft-size-logic.mjs`、`tow-route-logic.mjs` | 松山的位置表；飛機尺寸與轉彎半徑；後推與滑行的路線、速度上限（網頁尚未使用） |
| `pavement-logic.mjs` | 跑道、滑行道 W、CC、N1、3 號停機坪與航廈前混凝土（範圍為示意）的鋪面：外形、標線、燈位、四周的斜坡。`BAKED_GROUND` 圓內由烘焙的地面圖負責（網頁尚未使用） |
| `motion-logic.mjs`、`departure-logic.mjs`、`departure-texts.mjs` | 飛機實際的位置與動作；從停機位到起飛的階段表；這些階段給使用者看的文字（網頁尚未使用） |
| `departure-time-logic.mjs`、`reservation-logic.mjs`、`departure-save-logic.mjs` | 移動時的倍率限制與進行中的程序；飛機預先占用的地面；由保存的飛行恢復位置與階段（網頁尚未使用） |
| `clock-logic.mjs`、`time-logic.mjs`、`alerts-logic.mjs`、`runner.mjs` | 固定步長的時鐘；使用者選的倍率、限制與「等到完成」；需要立刻注意的狀況；唯一讓時間前進的模組（網頁尚未使用） |
| `flight-logic.mjs`、`air-logic.mjs`、`engine-power-logic.mjs`、`takeoff-speeds-logic.mjs`、`takeoff-program-logic.mjs` | 起飛的受力；大氣；慢車以上的引擎；重量與速度；示範如何操作與喊話（網頁尚未使用） |
| `airframe-logic.mjs`、`scene-frame-logic.mjs`、`pose-logic.mjs`、`flight-data-logic.mjs` | 由飛機的動作寫出機外活動部件的數值；跑道座標在場景中的位置；飛機姿態的矩陣與跟隨座標；儀表可顯示的數值與示範模式名稱（顯示器只用最後一個，其餘網頁尚未使用） |
| `road-logic.mjs` | 輪子壓過什麼：混凝土接縫、柏油裂縫、跑道中線燈與鋪面起伏。晃動與聲音讀同一份清單，所以同一條接縫同時看到、聽到，輕重也相同 |
| `wind-logic.mjs`、`airframe-motion-logic.mjs`、`airframe-bend-logic.mjs`、`wheel-clouds.mjs` | 每種天氣的風與陣風；機翼、引擎、起落架與駕駛艙怎麼晃，水霧與輪胎煙在哪裡；讓機翼連同掛在上面的一切一起彎的算式（顯示卡與規則同一份數字）；畫出水霧與煙 |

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

## 手指在 3D 畫面上做什麼

規則只有三條，由 `gesture-logic.mjs` 保證，新功能不要另外監聽畫布：

1. 按鈕與兩段開關放開時才動作；移動超過 10 px 就改成看四周。
2. 有 `grip` 的控制器先選取，再從藍圈內滑動。
3. 其他拖曳一律是看四周，按多久再拖都一樣。畫面還在動時按下的手指不會操作任何東西。

瀏覽器在手指離開後還會送出一次 `click`，送給當時在手指下的東西。`pointer.mjs` 取消了畫布上的這一次點擊，否則剛出現的操作列會被同一下按到。

點到不是控制器的部件時，`pointer.mjs` 先問 `on.part(name, x, y)`。由 `viewer.mjs` 的 `touchPart()` 回答：點在平板上回傳 `true`，表示平板自己處理了，連點兩下就算兩次，也不會標示、收起操作列或回正；其他部件回傳要說的話（例如小顯示窗的讀數），沒有就回傳空字串，之後和點空白處一樣。

畫面會為了控制器自己轉頭，只轉不縮放，由 `aim-logic.mjs` 的 `clear()` 計算：選取時與手機轉向後，藍圈和手柄的整段行程要在畫面內，也不被操作列擋住（`keepClear()`）；從引導的「帶我去」或平板的檢查單過去時，目標要在面板旁邊露出來（`bringIn()`）。直拿的手機看不到那麼寬，少了這一步，部件會在畫面外。

時間與距離的常數寫在 `gesture-logic.mjs`、`grip-logic.mjs`、`aim-logic.mjs`、`grip-panel.mjs` 和 `markers.mjs` 開頭。它們是設計判斷，還沒有真機資料，試用後在那裡調整。藍圈與標示平常不繪製，顯示時多一次繪製。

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
| `nod` | 公尺，煞車時機頭壓低、加速時抬高的量；`groundPitch()` 換算成機身俯仰，移動機身的模組要加上去，前輪才會留在地面 |
| `compression` | 0 為離地全伸，1 為停機時的壓縮量，煞車時前支柱可到 1.35；落地時應在數十分之一秒內變化，不可一步跳完 |
| `wheelSpeed` | 輪胎表面速度，公尺／秒；在地面等於地速，離地後遞減，煞車鎖死時為 0。畫面自己累加轉角 |
| `noseWheel` | 度，向右為正；`motion.noseWheel` 是弧度，要換算 |
| `stabiliser`、`elevator`、`aileron`、`rudder` | 舵面實際角度，後緣向上（方向舵向右）為正；沒有液壓的下垂仍由 `elevatorDroop`、`aileronDroop` 表示 |
| `reverser` | 兩具引擎各 0 到 1，填滑套實際位置 |

擾流板、縫翼、襟翼仍讀 `state.spoilers`、`state.slats`、`state.flaps`。`spoilers` 只有一組五片，左右同動；要做副翼協助側滾時須先改成左右各一組。機外模型以停機姿態建立，機身的俯仰、側滾與高度由場景移動，不在這裡。

已知問題：主起落架收放到中途時，側撐桿的中間關節會穿過支柱的前臂；收起後約有 4 到 5 公分露出機翼上表面。上游模型在機翼與支柱兩端畫出的插銷都得到同一條路線；逐一試過兩端的固定轉軸，不碰支柱的只有一個，但關節會高出機翼上表面約 37 公分。要改零件的外形才能解決，所以保留原樣，範圍由 `tests/aircraft-stays.test.mjs` 看住。鎖撐已改為往離開支柱的方向折，它的下段與致動器全程離支柱至少 2.5 公分；上段在中途會跟著側撐桿碰到支柱。

### 機翼、引擎與輪子的細微動作

`airframe-motion-logic.mjs` 的 `createAirframeMotion()` 每一幀讀一個普通物件（`flightOf(state)`）、實際秒數與風，寫出 `shown`。機外畫面已在 `aircraft.mjs` 接好；彎曲在頂點著色器裡做一次，所以引擎、襟翼、副翼、燈與影子不會和機翼分開，也不增加繪製次數。

- **真實比例，不放大。** 停在 4 節風裡完全不動，也不會多畫一幀。
- 晃動依實際時間，接縫依滾行的公尺數，所以每秒 30、60、144 幀相同；倍率只讓接縫來得更密，機翼不會晃得更快；`update()` 要收到 `hurry`，才不會晃得更大。
- 晃動不得回到飛行計算或儀表。飛行只讀風的 `mean`。陣風依實際時間，倍率不同時會落在不同的位置。
- 影子圖不必每幀重畫：材質記得畫影子時的彎曲，翼尖差超過 6 公分才要求重畫。
- 滑行時每 2.3 公尺另有一次看不見也聽不到的鋪面起伏。只有接縫的話太規律，多數速度下推不動機翼。
- 「減少動態」時不晃，但升力造成的彎曲與事件保留。`practice: true` 只讓駕駛艙不晃。

| 要接的人 | 讀什麼 |
| --- | --- |
| 移動機身與鏡頭 | 機身俯仰加上 `groundPitch(state.airframe)`；`shown.sway` 加在鏡頭上，不加在飛機上；`wheel-clouds` 要放在水平的座標裡（目前跟著飛機，停著時相同）；跳到別處或恢復保存的飛行時呼叫 `jumped()`；時間倍率改變時呼叫 `outside.setHurry(倍率)` |
| 聲音 | 不必傳。`audio-flight.mjs` 自己算一份同樣的晃動，取其中的 `creak`；接縫、裂縫與中線燈兩邊都讀 `road-logic.mjs` |
| 熱浪 | `bendPoint(NOZZLE, shown.tips, shown.engines)` 是左噴口的新位置；右側把 z 換成負值 |
| 降落 | `motion.phase` 用滑行階段以外的名字，在跑道上讓 `u` 增加，離開跑道後讓 `way` 增加，兩者不可同時增加；否則煙、水霧與接縫的位置會錯。其餘見 `flightOf()`；`tests/landing-kit.mjs` 是測試用的假航段，不是降落功能 |

還沒有：機身自己的彎曲、尾翼的抖動、引擎運轉中的振動（小於 1 公釐，畫出來只會閃爍）、反推打開、雨絲與雲跟著風改變。點選部件時仍用沒有彎曲的位置，飛行中翼尖最多差約 0.7 公尺。

## 新增一項地勤服務

1. 在 `src/ground-services.mjs` 加一筆：`label`、`help`、各階段秒數 `seconds`、訊息 `texts`、會擋住哪具引擎 `blocks`，以及需要的條件。面板按鈕會自動產生。
2. 在 `src/ground-layout.mjs` 寫車輛停放點、行進路線與使用的外形 `model`。服務會用到艙門時，在服務表寫 `door`：艙門就由服務負責，作業中不能從面板關上。`tests/ground.test.mjs` 會檢查車輛不碰到飛機、不停在危險區。
3. 需要人員時，加到 `src/ground-crew-logic.mjs`；需要新的車型時，加到 `scripts/ground/vehicles.mjs`（會升到艙門的在 `vehicles-at-doors.mjs`，共用零件在 `vehicle-kit.mjs`，姿勢在 `poses.mjs`）並重建地勤素材。

任何車輛到場或艙門打開，都會取消開車許可。這條規則在 `ground-logic.mjs`，新服務不必自己處理。

## 飛機移動時的顯示器

- PFD、ND、備用儀表只讀 `flightData(state)`，不讀 `state.motion`，也不讀場景的方位與標高；FCU 的選定值只畫成青色目標。停在 88 號停機位時航向約 187°；窗外場景要等接上飛機姿態才會轉到這個方向，在那之前仍朝約 155°，差 32°。
- V 速度與推力等級來自 `shownPlan(state)`：滑行起飛前是 `plannedTakeoff()` 的計畫，之後是正在執行的 `motion.plan`。SRS 期間速度目標是洋紅色的 V2；爬升時沒有速度目標，並寫明示範不採用 FCU 的速度，因為程式不照它飛。
- 畫面的方向（地平線、升降率、刻度、風向箭頭、舵面）由 `tests/displays-direction.test.mjs` 依實際畫出的位置檢查。
- 模式欄只寫 `flightModes()` 給的字，並一定附上「示範模式，不是認證的自動飛行系統」。
- 靜止時，改變的畫面全部立刻重畫。移動時由 `repaint(rows, state, now)` 決定，一格最多上傳一張：PFD 每秒最多 15 次、ND 10 次、E/WD 與小窗 5 次、其他 2 次；跟不上時大家一起變慢，不會有人輪不到。
- 移動時要每一格呼叫 `displays.update(state, now, screens.rows)`，小窗與平板才會一起排隊；`viewer.mjs` 目前還是每 0.5 秒分開呼叫一次。

## 新增一種聲音

1. 在 `src/audio-items.mjs` 的 `ITEMS` 加一筆。錄音寫在 `samples`，並在 `scripts/build-audio.sh` 加上來源與剪輯方式；合成音的波形寫在 `audio-beds.mjs`。
2. 持續的聲音寫在 `loops`：`hear(state)` 決定何時多大聲，`place` 是座艙內與機外的音量，`from` 是它在飛機上的位置。位置登記在 `mix-logic.mjs` 的 `SOURCES`，距離、方向與機身悶音就會自動套用。
3. 按下去的聲音寫在 `clicks`，由 `audio-samples.mjs` 的 `clickFor()` 指定給控制器；由狀態引起的寫在 `audioEvents()`。
4. 警告音寫 `alert: true`，講話時不會變小。單次播放的聲音本來就不會。
5. `audio.mjs` 只負責播放，通常不必改。先跑 `node --test tests/*.test.mjs`，再跑 `node tests/browser-sound.mjs`：它用瀏覽器算出最大聲時有沒有破音，以及準備聲音要花多久。

**改回某一種聲音**：每一筆都有 `now` 與 `before`。把它的代號加進同一檔的 `PUT_BACK`，執行 `bash scripts/build-audio.sh`，錄音也會照以前的方式剪。

**限幅**：從 −2 dBFS 開始作用，也就是語音檔的最高點，所以單獨一段語音不會被壓小；再高的部分由後面的圓滑上限接住。瀏覽器的壓縮器會自己加上增益（−2 dB 時約 1.1 dB），`makeUp()` 算出這個值再扣掉，所以平常的聲音不會變大。

## 飛機移動時的聲音

- 規則全在 `flight-sounds-logic.mjs`，只讀飛機的實際狀態（`readFlight()`），不讀選定值。每一層先算出那個位置真實的 dB(A)，加起來壓縮成喇叭能放的響度，再依真實比例分給各層。慢車以下什麼都不加，所以停著時的聲音和以前完全一樣。
- 三個聽的位置：座艙 `inside`、機外 `outside`、機翼上方的客艙 `cabin`。客艙視角還沒有做，`setPlace("cabin")` 已經可以用。
- 單次的聲音依滾過的公尺數，或數值越過某一點來觸發，不看時鐘；先排進聲音自己的時間軸，所以每秒 30、60、144 格聽起來一樣。時間加速時只會少播，不會多播；任何一秒內最多五個接縫、裂縫與中線燈。
- 網頁要做的事：移動時每一格呼叫 `audio.move(state)`；時間倍率改變時 `setHurry(倍率)`；陣風 `setWind({speed, mean, gust})`；練習模式 `setCalm(true)`；時間暫停與繼續時 `setStill(true/false)`；重設或載入存檔後 `jumped()`，漏叫時大的跳動也會自己發現；攝影機站在地上看飛機經過時，`setEar(at, 飛機的速度)` 會算出聲音晚到與音高變化。**目前只有 `sync()` 接上了網頁**，其他等移動接上時一起接。
- 降落還沒有做。規則已經會處理，做降落的人要提供 `readFlight()` 說明裡列出的欄位；測試用的是 `tests/landing-course.mjs` 寫好的過程，不是飛行計算。
- 新增一層：在 `LAYERS` 加一筆；新增單次聲：在 `HITS` 加一筆。波形寫在 `flight-tones-logic.mjs` 的 `FLIGHT_SOUNDS`。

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

`timing-logic.mjs` 是唯一的時間表，`inertial-cycle-logic.mjs`、`apu-cycle-logic.mjs`、`system-timer-logic.mjs` 依它推進。慣導與 APU 已經接到網頁；`system-timer-logic.mjs` 已有測試，但還沒有接上，那些時間網頁用的是舊的。

1. `inertial-cycle-logic.mjs` 管一組慣導隨時間的變化，`inertial-logic.mjs` 把三組接到旋鈕、電源與文字。`apu-cycle-logic.mjs` 與 `apu-logic.mjs` 也是這樣分工。
2. 備用儀表已經用真實的 90 秒，寫在 `standby-logic.mjs` 的 `ISIS_INIT_SECONDS`，和 `TIMES.standbyTest` 相同；接上時改讀 `TIMES`，不可留兩份。
3. `s.ir` 是旋鈕，`s.inertial` 是三組慣導實際做到哪裡，只有 `inertial-logic.mjs` 寫它。`settleInertial()` 在每次操作之後都會讓慣導跟上旋鈕與電源，所以極短的斷電也不會漏掉。
4. 畫面只問四個函式：`irAir()`（空速與高度，3 秒）、`irAttitude()`（30 秒）、`irHeading()`（300 秒）、`irNavigates()`（位置與地速，331 秒）。`irShown()` 把它們合成一個數字，左右兩側相同時共用一張貼圖。
5. 平板檢查單與起飛前的條件要等校準完成；逐步引導只要求把旋鈕轉到 NAV，不等校準，否則使用者會卡住五分半。
6. `s.apu` 是 APU 實際的狀態。`apuMaster`、`apuStarting`、`apuAvailable`、`apuSeconds`、`apuN`、`apuBleed` 只是同一件事的舊名稱，由 `apu-logic.mjs` 寫，別的地方只能讀；新的程式讀 `s.apu`。用過引氣後要冷卻，那段時間 `apuAvailable` 已經是否：不供電，也不供氣。
7. 聲音依 `apuLater()` 排程，它問的是同一份規則，所以音高與畫面上的轉速一致。
8. 儲存的航程讀回時用 `restoreInertial()` 與 `restoreApu()`：不可能的內容、或與旋鈕不符的，那一組慣導就重新校準，APU 則是關著。`motion`、`departure`、`airframe`、`groundSpoilers` 已在狀態裡，但還沒有東西會改變它們。

## 飛機移動的規則

這些模組已有測試，但還沒有接到網頁。`sim.mjs` 只用它們寫出起始狀態，所以會下載，但飛機不會移動。接上時：

1. 狀態已有 `motion`、`departure`、`airframe` 與 `groundSpoilers`。只有 `motion-logic.mjs` 可以寫 `state.motion`；FCU 的目標值不得進入它。
2. 時間只由 `runner.mjs` 推進，見下一節：`motion` 步驟呼叫 `advanceMotion()`（回傳要喊的話），`system` 步驟先呼叫 `advance()` 再呼叫 `advanceDeparture()`。測試用 `tests/motion-kit.mjs`。`timeStops()`（`departure-time-logic.mjs`）為真時（在空中結束）在步驟裡呼叫 `runner.pause()`，否則引擎會繼續耗油；按「再起飛一次」或「回到停機位」後呼叫 `resume()` 與 `jumped()`。
3. `state.motion` 的 `u`、`v` 是兩組主輪中間的位置，座標定義在 `airport-logic.mjs`；`departure-texts.mjs` 的 `NOTES` 說明哪些是示意，要顯示給使用者。
4. 按下後推後，就不能再呼叫地勤車輛、接電源線或開門：先問 `standRefusal()`，有理由就停用並顯示理由。`onStand()` 不夠，因為等待許可與接推機車時它仍為真。規則本身也會把闖入的車輛請走，或讓飛機停下並由 `stopReason()` 說明原因；`openNeeds()` 列出目前在等什麼。
5. 滑行用飛機自己的推力：引擎先加速，推力超過重量的 4 % 才會動，煞車由規則操作。慢車以上的 EGT 由 `engine-logic.mjs` 依 N1 計算（示意）。
6. 路線表第一次使用時計算一次，請在按下按鈕前先呼叫 `ourRoute()`。
7. 後推時啟動引擎：由推機車固定飛機，停留煞車必須放開；`start-checks-logic.mjs` 已依 `s.departure.tug` 判斷。後推完成後，使用者設定停留煞車、兩具引擎都在運轉，推機車才脫離。
8. 起飛示範中，停留煞車、減速板與襟翼手柄由示範程式操作，FCU 速度旋鈕也鎖住，因為程式不照它飛（`HELD_CONTROLS`）。移動任何控制器前先問 `departure-logic.mjs` 的 `heldText()`，有文字就不移動並顯示它。規則每一步都會把前三項放回，所以畫面與動作不會不一致。ENG MASTER 不在其中：關掉它就是引擎失效。
   - 地面擾流板：動作只把 `s.groundSpoilers` 設為 1，`flight-controls-logic.mjs` 依液壓與供電移動面板；升力與阻力依面板的實際角度計算。
9. 收起落架、推機車接上與脫離的秒數讀 `timing-logic.mjs` 的 `TIMES`。其他真實時間接上時也一樣，不可留兩份。
10. 三組慣導校準完成才能離開停機位，起飛前再查一次；校準中移動飛機會重新開始校準。`advanceInertial()` 讀 `state.motion.groundSpeed`，沒有 `motion` 時當成停著。
11. 隨機對話已經會讀 `state.motion.phase`，離開停機位就不播。
12. 到達跑道並且一切就緒後，10 秒自動起飛；`holdTakeoff()` 會讓它等使用者，在跑道上設定停留煞車也一樣，之後放開煞車也不會自動開始。離開停機位後保存的飛行，恢復後一律等使用者按「開始起飛」；「再起飛一次」也是。
    - 後推前要求的項目（自己的電力、慣導、防撞燈、FCU 高度高於 3,000 呎）在推機車開始推之前一直檢查；燃油只在按「開始後推」時問一次（1,500 公斤），起飛前再問 1,000 公斤。
    - `openNeeds()` 的 `control` 永遠是下一個有用的動作，沒有就是只能等待。`stageText()` 在飛機停在路上時就是 `stopReason()`。
13. 天氣改變時呼叫 `setWeather(s.departure, id)`，頁面開啟與恢復飛行後也要呼叫一次。起飛開始後，計畫不再改變。
14. 其他車輛與飛機要避開 `ownReservation()` 占用的地面；`motion-logic.mjs` 不會避讓它們。
15. 保存：`departure-save-logic.mjs` 的 `restoreDeparture()` 只相信階段、路線上的距離與階段內的秒數，其餘重新計算；恢復後飛機一定停著，使用者按「繼續」（`resumeTaxi()`）之前不會動，等推機車或等許可時保存的也一樣。

## 時間與倍率的規則

`runner.mjs` 整頁只有一個，也只有它可以讓時間前進。它不認識飛機的移動：步驟、限制與進行中的程序都由網頁交給它。這些模組已有測試，但還沒有接到網頁。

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
| `cockpit.opt.glb`、`cockpit.opt.json` | `node scripts/optimize-assets.mjs` | 新增控制器或改變登記表順序 |
| `cockpit.surface.*` | `node scripts/bake-surface.mjs` | 上一項的雜湊改變之後，一定要接著做；控制器多了位置或改變轉角時也要，因為陰影是依各個位置算的（測試不會提醒） |
| `surface-detail.*` | `node scripts/build-surface-detail.mjs` | 改變材質細節 |
| `public/assets/aircraft/*` | `node scripts/build-aircraft.mjs` | 改變 `aircraft-parts.mjs`、`aircraft-fit.mjs`、`aircraft-lamps.mjs` 的編號、塗裝或 `scripts/aircraft/`；`aircraft-gear.mjs`、`aircraft-linkage-logic.mjs`、行程表改變時也要；首次約 10 分鐘，中斷後可接續 |
| `public/assets/ground/*` | `node scripts/build-ground.mjs` | 改變車輛、人員外形或姿勢 |
| `public/assets/rcss/*` | `node scripts/build-terrain.mjs` | 改變機場、市區示意圖或雲；`--only city` 只做市區 |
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
SMOKE_LAYOUT=landscape node tests/browser-hands.mjs                     # 看四周不誤觸、太擠先拉近、操作列、靜止時不重畫
```

- `SMOKE_LAYOUT` 是 `desktop`、`phone` 或 `landscape`（手機橫向）；`SMOKE_SHARD=1/4` 只做四分之一，讓每次執行約一到兩分鐘；`SMOKE_PARTS` 可只跑其中一段。
- 瀏覽器測試在 CI 使用軟體繪圖，只能證明功能正確，**不能**代表手機幀率。
- `tests/browser-kit.mjs` 會收集頁面錯誤、被拒絕的著色器、WebGL 錯誤與「載入失敗」的警告；任何一項都讓測試失敗。故意中斷下載的測試，要自己說明預期的那一筆。
