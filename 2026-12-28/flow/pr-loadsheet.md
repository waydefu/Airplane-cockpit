## 看得到的改變

- 油加好、行李裝完、貨艙門關上、旅客都進了機艙，最後載重表就會送到平板（「離場」的第二部分）。
- 上面的人數、行李件數與燃油，是那一刻實際在飛機上的，不是預定的數量。還沒到齊時，這一頁只寫還差什麼；提早叫地勤離開時寫「不再上了」「不再裝了」「不再加了」，不會寫到齊。
- 左下角出現「載重表到了：看一看」，按下去就到左平板。看過之後，這個位置就讓給「等的時候：繞機檢查」。載重又變了，舊的就作廢，會送來新的一張，按鈕也再出現。
- 重量用白話寫：零油重量（不含油）、總重（含油）、最多可以多重。手冊有說明。
- 只是按按鈕去看，不會停下快轉，也不算你自己選的分頁：平板之後照樣自動換頁。
- 不看、不接受也可以，什麼都不會等它。回答座艙長可以關門時，就當作已經用無線電收到（示意）。

Refs #25

## 驗證

- 測試的 commit：`99b116b`（已接上 main `2c6a764`，#121 在裡面）
- 指令與結果：
  - `node --check`：全部通過
  - `node --test tests/*.test.mjs`：1571 項全部通過（在 `5efc60c`；`99b116b` 只再改了瀏覽器測試與工作表，之後重跑了 `workflows` 與 `style` 兩個檔案，通過）
  - `bash scripts/verify-assets.sh`：通過
  - `browser-touch` 手機（tablet、waiting、look、strip、jump、cockpit、rest、low、card、rules）：通過
  - `browser-screens` 手機與電腦、`browser-outside` 手機與電腦（只有 walk）、`browser-keep`、`browser-lean`、`browser-time` 手機：通過
  - `browser-story` 手機（guide、real）、`browser-depart` 手機（lead、switch）：通過
  - `browser-smoke` 手機（fallback、mobile、landscape、network:crew、network:apply、network:lost、network:modules）：通過
  - 上面有 10 項第一輪沒有過（look、jump、cockpit、screens 兩種、guide、lead、network 的 apply、lost、modules；jump 和 apply 各失敗兩次）。原因是這台機器有時連不到 jsDelivr，three.js 的檔案拿不到；重跑原封不動的測試後都通過。大部分畫面上直接寫著是哪個檔案；`network:apply` 與 `network:lost` 只寫逾時，所以另外加了診斷重跑，抓到的兩次失敗都是 jsDelivr 的檔案全部拿不到，網站自己的檔案沒有失敗。測試、上限和門檻都沒改
- 沒跑的檢查與原因（`NOT_RUN`）：`browser-outside` 的 views，`browser-touch`、`browser-story`、`browser-depart`、`browser-smoke` 的其他部分，`browser-chatter`、`browser-hands`、`browser-sound`、`browser-haze`、`browser-land`、`browser-controls`，以及 `browser-keep`、`browser-lean`、`browser-time`、`browser-smoke` 的電腦版：沒有改到相關功能，留給 CI。CI 看這個 PR 的檢查
- 誰複查過：另一位沒有參與的代理複查兩次。第一次（`b24a6a6` 到 `b3bda7f`）提出七點，在 `be128e6` 與 `fd66d21` 處理；第二次（`99b116b`，已接上 main）確認七點都修好，另外找到一點：地勤提早走時，接受之後平板還停在載重表，不翻到下一頁。`f529e27` 修好並加了測試，單元測試 1573 項通過

## 還沒做、還沒確認

- 真機：`NOT_RUN`
- 直拿小手機時平板的字偏小（360×640 約 11 px）。鏡頭靠近最多只能大一成；要改就得一起改六個分頁的排法，另外提案
- 在平板上自己點箭頭或「接受」，還是會停下快轉，和以前一樣
- 重心沒有算；滑行用掉的油沒有扣。每位旅客、每件行李與空機的重量是示意
- ANSV 的報告（REFERENCES 第 18 節）只有一個人讀過原文。複查的人只看到檢查訪客的頁面，沒有繞過，所以沒有第二個人核對

## 影響

- 多下載多少：壓縮後約 5.9 KB。沒有新的模型、圖片或聲音，也沒有多的繪製次數：平板用原來的畫面
- 素材、授權或雜湊有沒有變：沒有
- 有沒有改到 `.github/`、`governance/` 或檢查腳本：改了 `.github/workflows/browser-smoke.yml`，`browser-touch` 多一個工作（`tablet`，本機 179 秒）。連線不好的測試（`network`）也拆成兩個工作（`1a62ecc`）：在 #122 上 16 段全部通過，卻因為機器慢，跑到 20 分鐘的上限被中斷；另加一項測試確保沒有漏掉任何一段。權限、時間上限和總關卡沒變
- 怎麼退回（沒寫就是還原這次合併）：還原這次合併。新存檔多出的一欄，舊版本會略過

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01SVHoFuhy8FpLR8dMRm3WpE
