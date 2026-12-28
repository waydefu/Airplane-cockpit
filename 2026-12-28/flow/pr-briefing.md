**這個 PR 接在 #123（最後載重表）後面，#123 還沒合併。請先合併 #123。**

## 看得到的改變

- 油加好、旅客正在上機，而且引導還要等一分鐘以上時，左下角出現「等的時候：起飛簡報」。按下去就到左平板，一共三頁，點最下面一列看下一頁：
  - **今天**：風、能見度、雲、跑道 10。和窗外是同一份天氣。
  - **怎麼起飛**：襟翼、推力、V1／VR／V2、飛到哪裡、FCU 上設的高度。
  - **萬一**：今天要注意的天氣、V1 之前與之後怎麼辦。引擎故障寫明「這裡沒有做」。
- 襟翼手柄還沒放時，寫的是計畫：襟翼 1+F，速度照預定的旅客、行李與燃油都上來之後的重量算，並註明「手柄還沒放」。手柄放好以後，寫的是實際設定的，和「離場」與主飛行顯示器相同。
- 最後一頁點「看完了」就回到原來的地方，和「退回」一樣。平板也回到原來那一頁。看過之後，按鈕讓給繞機檢查。
- 看的時候平板不會自動換頁；按這個按鈕不會停下快轉。
- 不看也可以，什麼都不會等它。內容是示意，不是任何航空公司的簡報，也不是性能計算。
- 另外修好一個原本就有的毛病：按「帶我去」之後，機器或手機一慢，藍色的圈會在畫面還在轉時就出現，這時點下去沒有反應。現在畫面停下來才出現圈。
- 平板「離場」多了三部分：前兩部分數 1／2、2／2，簡報自己數 1／3 到 3／3。

Refs #25

## 驗證

- 測試的 commit：`1e66f56`（已接上 #123 的 `f529e27`）；最後一個 commit 是 `4365a42`
- 指令與結果：
  - `node --check`：全部通過
  - `node --test tests/*.test.mjs`：1584 項全部通過
  - `bash scripts/verify-assets.sh`：通過
  - `browser-touch` 手機（tablet、waiting、rules）：通過。tablet 從按鈕出現走到「看完了」，三種手機大小都看過按鈕
  - `browser-screens` 手機與電腦、`browser-story` 手機（guide、real）、`browser-keep` 手機、`browser-smoke` 手機（mobile、network:modules）：通過
  - 最後一個 commit：單元測試 1584 項、`browser-touch` 手機（early、side、jump、tablet）通過
- 沒跑的檢查與原因（`NOT_RUN`）：`browser-touch`、`browser-story`、`browser-smoke` 的其他部分，`browser-depart`、`browser-outside`、`browser-time`、`browser-lean`、`browser-chatter`、`browser-hands`、`browser-sound`、`browser-haze`、`browser-land`、`browser-controls`，以及除了 `browser-screens` 以外的電腦版：留給 CI。其中 `browser-touch`（look、jump、strip、card）、`browser-depart`（lead）、`browser-smoke`（fallback、network:crew）在複查前的版本 `5ec0f5f` 通過，修正之後沒有重跑。CI：還沒推上去，所以還沒跑
- 誰複查過：另一位沒有參與的代理複查過一次（`ece146b`），提出三點和一句要補的來源，在 `f53a9b9` 與 `1e66f56` 處理。同一位再複查 `1e66f56`：三點都修好，另有兩個小問題（從副駕駛席按「看完了」會被換到機長席、轉頭看平板讀完不算看過），已在最後一個 commit 處理，這個 commit 沒有再複查

## 還沒做、還沒確認

- 真機：`NOT_RUN`
- 流暢度沒有量
- 滑行用掉的油沒有從計畫裡扣，所以真正起飛時，速度可能差一點
- 沒有放的：離場程序、滑行路線、飛機缺點、單引擎程序，因為這裡沒有做
- 時機是自己選的：來源裡一位機長在收到許可之後才做，另一位受訪者建議趁旅客還沒上機時做（REFERENCES 第 19 節）

## 影響

- 多下載多少：壓縮後約 4.3 KB。沒有新的模型、圖片或聲音，也沒有多的繪製次數
- 素材、授權或雜湊有沒有變：沒有
- 有沒有改到 `.github/`、`governance/` 或檢查腳本：`browser-smoke.yml` 的 `browser-touch` 那一列多了 `early`（每張畫面都慢 0.4 秒時，圈一出現就點，要有反應；修之前會失敗）。其他改變屬於 #123
- 怎麼退回（沒寫就是還原這次合併）：還原這次合併。新存檔多出的一欄，舊版本會略過

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01SVHoFuhy8FpLR8dMRm3WpE
