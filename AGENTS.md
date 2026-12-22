# Airplane-cockpit 工程約束

- 目標：A320neo 網頁駕駛艙，繁體中文指南；非認證航空訓練工具。
- 禁止將選定目標當成實際飛行狀態；未實作功能必須清楚標示。
- src/app.mjs 負責啟動與串接；ui.mjs 負責介面元件；guide.mjs 負責燈號文字與引導；viewer.mjs 負責渲染生命週期；performance.mjs 負責畫質分級與幀率；views.mjs 負責固定視角；look.mjs 負責座艙內轉頭與縮放（眼睛位置固定在飛機座標，不得穿出機艙）；pointer.mjs 是 3D 畫面唯一的手指與滑鼠監聽，gesture-logic.mjs 決定每根手指的用途（未選取的控制器被拖曳時一律只看四周）；grip-logic.mjs、aim-logic.mjs、grip-panel.mjs、markers.mjs 負責選取後的調整、拉近、操作列與標示；interaction.mjs 負責控制器識別；displays.mjs 負責航電畫面；feedback.mjs 負責按鍵動畫與燈號；materials.mjs 負責座艙材質與日光；environment.mjs 負責窗外場景；audio.mjs、atc.mjs 負責聲音；sim.mjs 負責狀態；download.mjs 負責所有下載（次序、續傳、重試、校驗），store.mjs 負責瀏覽器儲存，code.mjs 負責匯入前先取得程式檔，cockpit-model.mjs 負責座艙模型的下載次序，small-pictures.mjs、textures.mjs 負責先小後大的圖片，loading.mjs 負責載入進度與診斷畫面。新增 viewer.mjs 會用到的模組時，要列入 code.mjs；更新 three.js 版本時，index.html 的四處版本與 code.mjs 的解碼器雜湊要一起改。大型素材一律經 download.mjs 取得，不得直接 fetch。*-logic.mjs 不得依賴 three，以便用 node 測試。
- GPL-2.0 資產必須保留完整對應來源、授權及署名；不得引入無授權程式或不相容素材。更新資產需重新審查五項雜湊。
- 變更前讀 README、docs/ROADMAP.zh-TW.md；保持小範圍 PR，不直接改 main。
- 驗證：for file in src/*.mjs; do node --check "$file"; done；node --test tests/*.test.mjs；bash scripts/verify-assets.sh；瀏覽器 smoke。區分 CI、公開部署和真機證據。
