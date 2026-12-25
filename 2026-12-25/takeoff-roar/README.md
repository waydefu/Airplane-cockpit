# 起飛聲音試聽檔

用網站自己的合成錄下來，各 52 秒：慢車 3 秒、加油門、滾行、離地、爬升。同一套音量、沒有另外調大小聲，前後可以直接比。

| 檔案 | 位置 | 版本 |
| --- | --- | --- |
| `before-cockpit.mp3` | 座艙內 | 改前 |
| `after-cockpit.mp3` | 座艙內 | 改後 |
| `before-outside-front.mp3` | 機外，正前方 | 改前 |
| `after-outside-front.mp3` | 機外，正前方 | 改後 |

全部是計算出來的聲音，**不是 A320neo 的錄音**；大小與比例是示意。做的人聽不到聲音，只看過數字。請戴耳機和用手機喇叭各聽一次。

## 第二批（`-2`）：推力越往上越有料

各 28 秒：停在跑道上，慢車 3 秒，推力桿分四段往上推（N1 目標 40、55、67、76 %），轉速照引擎的慣性跟上。同一套音量，前後可以直接比。

| 檔案 | 位置 | 版本 |
| --- | --- | --- |
| `before-engine-push-2.mp3`、`after-engine-push-2.mp3` | 引擎旁 | 改前（目前的公開版本）、改後 |
| `before-cockpit-push-2.mp3`、`after-cockpit-push-2.mp3` | 座艙內 | 同上 |

上面沒有 `-2` 的四個檔是第一版，那之後音量比例又調過。

單獨的聲音層，引擎旁、兩具引擎、N1 76 %，各 10 秒，單聲道 48 kHz、16 位元，沒有背景聲：

| 檔案 | 內容 |
| --- | --- |
| `layer-low-end-2.wav` | 低頻的嗡鳴 |
| `layer-jet-roar-2.wav` | 噴流的吼聲 |
| `layer-buzz-saw-2.wav` | 風扇葉尖的鋸齒聲 |

要別的推力、位置或長短：在網站的分支開網頁伺服器（`python3 -m http.server 8123`），裝好 Playwright，執行

    node record-layers-2.mjs http://127.0.0.1:8123/ out.f32 outEngine ThrustOutside 65

最後兩項是要留下的聲音（`HumOutside`、`ThrustOutside`、`Buzz`；座艙內把位置改成 `inside`，用 `Hum[12]?$`、`Thrust[12]?$` 或 `Buzz`）與固定的 N1；都不寫就是四段推力、全部的聲音。
