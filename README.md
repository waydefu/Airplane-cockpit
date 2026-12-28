# Airplane-cockpit：A320neo 3D 駕駛艙

在手機或電腦瀏覽器裡坐進 A320neo 機長席，停在松山機場，替飛機接上電源、啟動兩具引擎，也可以走到機外看地勤作業。介面為繁體中文。

網站：https://waydefu.github.io/Airplane-cockpit/

**這是網頁展示，不是完整飛行模擬器、原廠操作手冊或航空訓練設備。**

**願景：點開網址，用手機坐進 A320，照標準流程從冷艙飛到另一座機場。** 進度見[總表](https://github.com/waydefu/Airplane-cockpit/issues/25)，接手請先讀[總交接](docs/HANDOVER.zh-TW.md)。

![松山機場的 A320neo，正在加油、裝載行李與補給餐點](docs/images/outside-services.jpg)

## 功能

- 機外六個視角：全機外型、會轉的風扇、會動的襟翼與艙門；點任何部位會說明它是什麼。
- 地勤：外部電源、登機梯、旅客登機、行李、加油、餐車，數量可以自己選；以及開車前的淨空確認。
- 從上機到起飛的完整流程：引導會說還在等誰，塔台依流程給許可（自撰的標準用語，示意）。
- 燈：開燈順序照真機，地勤走開後才能開刺眼的燈；夜裡會照亮地面、人與車。
- 3D 駕駛艙：十三個視角，可直接操作 3D 面板：按鈕點一下，旋鈕與手柄先選取再滑動，有按壓動畫、燈號、聲音與震動。
- 電力、APU、引氣、引擎啟動到慢車、液壓、襟翼與擾流板、燃油、艙門、內外燈光、ADIRS 與 FCU 目標值的簡化邏輯，附逐步引導。
- PFD、ND、E/WD、SD、MCDU 自行繪製；沒有模擬的數值顯示琥珀色 XX。
- 備用儀表、時鐘與電池電壓的小顯示窗；兩側平板有會自動打勾的示範檢查單與地勤狀態。還沒做的小窗會寫明「未實作」。
- 松山機場窗外場景：以公開高度與衛星資料繪製的真實地面、河流與海，日夜變化、晴雲雨霧與晚霞。天空為電腦繪製，天氣是虛構的；市區樓房是示意。
- 手機介面：手指直接推動面板上的旋鈕與手柄；引導列一直看得到，會說明原因，並在 3D 畫面圈出下一個控制器。
- 四個起點：冷艙、登機完成、準備後推、跑道頭；都是照規則走到的真實狀態。
- 接著上次：關掉網頁後，飛機停在離開的那一刻，下次從同一點繼續。
- 每台機器有自己的聲音，依距離、方向與艙門開關變化；有人講話時背景會變小。
- 等待時可讓時間走快：×1 到 ×16，或「等到完成」；語音維持常速。
- 預錄的塔台示範與中英字幕；隨機播放上過新聞的真實塔台通話（合成語音重現，附來源）與機組廣播。
- 內建幀率測試，可在自己的手機上量測。

可以從 88 號停機位後推、滑行到跑道 10，起飛爬升到 3,000 呎：由示範程式操作，滑行也可以自己來；不是認證的自動飛行系統。推力手柄、操縱桿、自動駕駛、FMGS 與航路飛行尚未實作，詳見[操作說明書](docs/MANUAL.zh-TW.md)。

## 在本機執行

靜態網站，不需建置：

    python3 -m http.server 8000

開啟 http://localhost:8000/ 。three.js 大部分由本站提供；它的繪圖程式與貼圖解碼器因授權不由本站散布，瀏覽器會向 cdn.jsdelivr.net 取固定版本，連不上時改向 unpkg.com，因此需要網路。

## 程式架構

| 檔案（src/） | 負責 |
| --- | --- |
| app.mjs | 啟動與串接 |
| ui.mjs、guide.mjs | 介面元件、設定儲存；燈號文字與逐步引導 |
| sim.mjs | 飛機系統狀態，唯一的狀態來源 |
| runner.mjs、time*.mjs、clock-logic.mjs | 時間如何前進；倍率、限制與「等到完成」 |
| viewer*.mjs、performance.mjs | 渲染生命週期；畫質分級、60 幀上限、動態解析度、幀率測試 |
| views.mjs、look.mjs、look-logic.mjs | 固定視角；從座位上轉頭與縮放 |
| interaction.mjs | 辨認手指下的 3D 控制器 |
| pointer.mjs、gesture-logic.mjs、grip*.mjs、aim-logic.mjs、markers.mjs | 每根手指的用途；選取後的滑動與操作列；太擠時拉近 |
| displays.mjs、displays-logic.mjs | 航電畫面 |
| feedback.mjs、feedback-logic.mjs | 按鍵動畫、燈號、背光 |
| haptics.mjs、haptics-logic.mjs | 手機震動與它的強度 |
| materials.mjs、materials-logic.mjs | 座艙材質、預先計算的陰影、依太陽位置更新的日光 |
| environment*.mjs | 窗外場景、時間與天氣 |
| sky*.mjs | 天空、雲與它們帶來的光 |
| region-logic.mjs、stand-logic.mjs、land*.mjs、ground-height-logic.mjs | 松山周圍的真實地面；載入失敗時改用預先算好的遠山圖 |
| outside.mjs、aircraft*.mjs、ground*.mjs、passenger*.mjs | 機外場景、全機外型、地勤、登機的旅客 |
| turnaround-logic.mjs、load-logic.mjs | 上機作業做到哪、還在等誰；旅客、行李、餐車、加油的數量 |
| lights-order-logic.mjs、ship-light-logic.mjs、airport-lamps.mjs、road-lamps*.mjs | 哪些燈什麼時候開；飛機的燈照到什麼；機場的燈與車燈 |
| departure*.mjs、taxi*.mjs、tug*.mjs | 後推、滑行（自動或手動滑行）、起飛 |
| sounds.mjs、audio*.mjs、mix-logic.mjs、atc.mjs、speech*.mjs、chatter*.mjs | 啟動聲音；音效；塔台示範；語音播放；隨機對話與機組廣播 |
| download.mjs、download-logic.mjs、store.mjs | 下載：依重要性排隊、斷線續傳、重試、校驗；瀏覽器儲存 |
| code.mjs | 匯入座艙、機外、聲音的程式前，先把檔案取齊 |
| cockpit-model.mjs、small-pictures.mjs、textures.mjs、ktx2-logic.mjs、model-pack-logic.mjs | 先用小圖打開座艙，再換上清晰圖片；圖片解碼；模型外形的還原 |
| gpu-only.mjs、picture-levels*.mjs、graphics-watch.mjs | 上傳後放掉網頁自己的副本；放掉與補回大圖；繪圖環境遺失後重建 |
| outlook-logic.mjs、ambient-logic.mjs、viewer-backdrop.mjs | 看不到窗外或沒有東西在動時不繪製；座艙縫隙後的深色外殼 |
| loading.mjs、progress-logic.mjs | 載入畫面、下載狀態、診斷清單 |
| state-save*.mjs、start-screen.mjs、begin-*.mjs、restart.mjs、awake*.mjs、layers*.mjs | 保留飛機狀態、「接著上次」與起點；座艙中螢幕不關；手機返回鍵 |

完整的模組表與「如何新增控制器、視角、系統、地勤服務」見[架構指南](docs/ARCHITECTURE.zh-TW.md)。`scripts/` 內是離線產生素材的程式，網站本身不需要執行它們。

## 驗證

    for file in src/*.mjs; do node --check "$file"; done
    node --test tests/*.test.mjs
    bash scripts/verify-assets.sh

瀏覽器測試需要 Playwright 與 Chrome：先啟動上面的伺服器，再執行 `tests/browser-*.mjs`（`browser-kit.mjs` 與 `browser-network.mjs` 由其他測試引用，不必單獨執行）。它們使用軟體渲染，能驗證載入、點選與版面，**不能證明手機幀率**。`SMOKE_PARTS=network node tests/browser-smoke.mjs` 只測試斷線、停滯、缺檔與低速連線；它使用 `tests/net-server.mjs`，一個可以故意出錯的本機伺服器。

## 授權

專案程式與模型資產為 GPL-2.0-only／GPL-2.0，完整對應來源隨網站提供。其他素材見[授權與來源審查](docs/LICENSE-REVIEW.zh-TW.md)，事實依據見[參考資料](docs/REFERENCES.zh-TW.md)，程式架構與維護方式見[架構指南](docs/ARCHITECTURE.zh-TW.md)，後續規劃見[交付門檻](docs/ROADMAP.zh-TW.md)。

錯誤與建議請開 [issue](https://github.com/waydefu/Airplane-cockpit/issues/new/choose)；安全漏洞請照 [SECURITY.md](SECURITY.md) 私下回報。
