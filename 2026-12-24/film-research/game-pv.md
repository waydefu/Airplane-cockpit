# 遊戲 PV 與實機演示影片怎麼拍：給《甦醒》的研究

查證日期：2026-12-24。

## 0. 怎麼讀這份報告

三種標記：

- **〔來源〕**：網頁上這樣寫，附網址。
- **〔量測〕**：我對 `A320-甦醒-第五版.mp4` 抽格、量響度，或讀 `cut101.py` 剪接表得到的。
- **〔判斷〕**：沒有資料能證明，是我的推論。

限制先說：

- **我沒有看過本報告提到的任何一支別人的影片。** 片名、頻道、片長取自 YouTube 搜尋結果頁的文字；內容描述來自文章，會寫明是誰說的。只有《甦醒》是我抽格看過的（每秒一格，重點段落每秒 2 到 8 格）。
- 《甦醒》的聲音我只能量，不能聽。音色、好不好聽、開關聲清不清楚，要人來聽。
- Derek Lieu 的 GDC 2018 演講只讀到官方簡介，沒看到內容；Aftermath 的「遊戲錄影導演」專訪要付費，沒讀到。
- 日本製作人談「PV 開頭幾秒、怎麼對音樂」的一手資料，這次幾乎查不到。日式部分以片長和少數訪談為主，證據比歐美弱。

## 1. 最重要的七件事

1. 陌生觀眾只給你不到 10 秒，而且可能沒開聲音。〔來源〕[Steamworks](https://partner.steamgames.com/doc/store/trailer?l=english)
2. 一鏡一個意思。「玩家扳這個桿，這扇門就開」是 Lieu 自己舉的例子；跟這個意思無關的東西都拿掉。〔來源〕[Lieu：怎麼選畫面](https://www.derek-lieu.com/blog/2020/4/13/how-to-select-good-game-capture)
3. 要有高有低。「沒有高處，低處就不像低處。」〔來源〕[PC Gamer 訪 Lieu](https://www.pcgamer.com/the-art-of-making-effective-game-trailers)
4. 先定音樂再剪；最好、最有動感的畫面留給音樂最大的峰。〔來源〕同上；[Lieu：Riven](https://www.derek-lieu.com/blog/2024/7/21/riven-remake-launch-trailer)
5. 操作聲是節奏的一部分，像多一軌打擊樂；為了合拍可以稍微移動。〔來源〕[Lieu：為什麼要有音效](https://www.derek-lieu.com/blog/2020/1/10/why-your-game-trailer-needs-sound-effects-on)
6. 沒名氣的作品要早點讓人看到「實際在動的畫面」。〔來源〕桜井政博，[AUTOMATON](https://automaton-media.com/articles/newsjp/20240131-280768/)
7. 最後一鏡就是觀眾帶走的感覺，把自己最怪的地方大方亮出來。〔來源〕M. Joshua Cauller，[Game Developer](https://gamedeveloper.com/business/launch-trailers)

## 2. PV 的類型、長度與結構

### 2.1 類型對照

片長是 YouTube 標示的長度。「開頭、節奏、結尾」是綜合第 2.2 節來源後的**歸納**，不是逐支看片的結果。

| 類型 | 任務 | 常見長度 | 開頭 | 節奏 | 結尾 |
| --- | --- | --- | --- | --- | --- |
| 概念／前導 | 讓人記住一種感覺 | 1 到 2.5 分 | 一個畫面、一個疑問 | 慢，資訊少 | 片名，不解釋 |
| 劇情 | 人物、關係、危機 | 2 到 3.5 分；小島作品可到 10 分 | 對白或反常的一幕 | 對白與音樂峰值輪流 | 懸念，再補一鏡 |
| 實機／玩法 | 你會做什麼 | 剪輯版 1.5 到 3 分；演示版 10 到 20 分 | 直接動手 | 由簡到難 | 最難或最漂亮的一次 |
| 系統／單項介紹 | 只講一件事 | 30 秒到 3 分 | 名稱＋動作 | 每項一小段 | 名稱、日期 |
| 上市預告 | 叫人現在去玩 | 1.5 到 3 分 | 最強的畫面 | 越來越密，有高潮 | 日期、平台、網址 |

### 2.2 製作人怎麼說

**長度**
- Lieu 自己做遊戲預告瞄準 90 秒；「預告」這個詞讓人期待短而快，深入演示則 5 到 10 分鐘也合理。名稱和內容要一致。〔來源〕[片長與名稱](https://www.derek-lieu.com/blog/2018/12/20/ideal-game-trailer-length-and-labeling)
- 他也說不必執著秒數，剪接才決定感覺多長。〔來源〕[PC Gamer](https://www.pcgamer.com/the-art-of-making-effective-game-trailers)
- 《甦醒》98 秒，落在這個範圍。**長度不是問題。**〔判斷〕

**開頭**
- 冷開場要短、好看、幾乎不需要前情。〔來源〕[The Cold Open](https://www.derek-lieu.com/blog/2018/9/29/the-cold-open)
- 近年重視前 6 秒；冷開場是自成一段的 5 到 10 秒。如果沒有讓人想問的問題，留不住人。他列出六種：快閃預告、從中間切入、回憶、騙你一下、最後才揭名、謎題。〔來源〕[開場剪法](https://www.derek-lieu.com/blog/2019/10/2/editing-an-engaging-trailer-opening)
- 但他也說冷開場不是人人適用。2026 年他喜歡的《Drawquarium》過了一半才出現玩法。〔來源〕[2026 年最愛](https://www.derek-lieu.com/blog/2026/12/22/my-favorite-game-trailers-of-2026)
- 片頭不要放商標。〔來源〕Cauller，[最糟的預告片錯誤](https://gamedeveloper.com/business/worst-trailer-mistakes)

**中段**
- 六段骨架：冷開場、介紹、升高、轉折、高潮、尾扣（Button，最後一個動作或笑點）。上升途中要有小高峰，而且必須和剛剛講的事有關，否則像離題。〔來源〕[上升線](https://www.derek-lieu.com/blog/2018/9/16/the-trailer-line-of-rising-action)
- 同一類東西連剪不要超過三個。〔來源〕[節奏](https://www.derek-lieu.com/blog/2020/11/16/how-to-think-about-pacing-in-a-trailer)
- 教一次，考一次，再加難。〔來源〕Cauller，[上市預告](https://gamedeveloper.com/business/launch-trailers)

**結尾**
- 《Spiritfarer》上市預告：第一個高潮後，音樂慢下來約 5 秒讓人喘口氣；看起來要結束了，黑底出現「Learn to say goodbye」，接著是全片最長、約一分鐘的安靜收尾。〔來源〕Lieu 的[逐段分析](https://www.derek-lieu.com/blog/2020/11/16/how-to-think-about-pacing-in-a-trailer)
- 這和《甦醒》「高潮→黑底字卡→地勤長鏡頭」是同一種形狀。**結尾結構有先例，不用改。**〔判斷〕

### 2.3 實際作品

| 區塊 | 作品 | 片長 | 說明 |
| --- | --- | --- | --- |
| 日式：劇情／戰機 | [《空戰奇兵 7》E3 2018](https://www.youtube.com/watch?v=wvA2Qswz2xE) | 1:53 | |
| 日式：單項 | 《空戰奇兵 7》機體介紹 | 30 秒 | 製作人下元學：做給不熟戰機的人看，縮到 30 秒是為了輕鬆看、好在 Twitter 傳。[Fami 通](https://www.famitsu.com/news/201901/22170777.html) |
| 日式：系統 | [《魔物獵人 荒野》武器介紹（太刀）](https://www.youtube.com/watch?v=P4J7_I8rBV8) | 0:57 | 我看到的三支是 47 到 82 秒，[總集](https://www.youtube.com/watch?v=nXmWxSFV3F4) 13:04 |
| 日式：上市 | [《艾爾登法環》](https://www.youtube.com/watch?v=5GEhrq2dH0k) | 2:51 | 另有[實機預覽](https://www.youtube.com/watch?v=Tw-zJ3bAg08) 19:18 |
| 日式：演示 | [《薩爾達 王國之淚》青沼英二親自玩](https://www.youtube.com/watch?v=r1dytEjbUqo) | 13:44 | |
| 日式：作者型 | [《死亡擱淺 2》](https://www.youtube.com/watch?v=6cs-A1rNvEE) | 9:41 | 小島親自坐上剪接機，沒空剪時先在腦中挑歌。[Game*Spark](https://www.gamespark.jp/article/2025/02/07/149220.html) |
| 二次元手遊（中國） | [《原神》角色實戰介紹（魈）](https://www.youtube.com/watch?v=-tCIg3NQh6Y) | 1:50 | 我看到的角色影片約 1:50 到 3:17 |
| 歐美大作 | [GTA VI 預告 2](https://www.youtube.com/watch?v=VQRLujxTm3c) | 2:47 | Lieu 批評：沒有節奏；打耳光的鏡頭從「手已經揮過臉」才開始。[評論](https://www.derek-lieu.com/blog/2025/5/24/gta-vi-trailer-2-review) |
| 獨立 | [Hades 1.0 上市](https://www.youtube.com/watch?v=Bz8l935Bv0Y) | 1:33 | |
| 獨立 | [Spiritfarer 上市](https://www.youtube.com/watch?v=Xu4JHmcfrtw) | 2:41 | 見 2.2 |
| 飛行模擬 | [微軟飛行模擬 E3 2019](https://www.youtube.com/watch?v=ReDDgFfWlS4) | 1:45 | 微軟說是即時 4K 畫面。[GameSpot](https://www.gamespot.com/articles/xbox-e3-2019-microsoft-flight-simulator-is-back/1100-6467548/) |
| 飛行模擬 | [微軟飛行模擬 2024 公布](https://www.youtube.com/watch?v=p3xp-SnZDoY) | 2:15 | 展示搜救、空中滅火等任務。[FSElite](https://fselite.net/content/microsoft-flight-simulator-2024-announced/) |
| 飛行模擬 | [X-Plane 12](https://www.youtube.com/watch?v=N05KBMKuXXU) | 2:42 | 官方委託 AviationLads 製作。[FSElite](https://fselite.net/content/watch-the-official-x-plane-12-trailer/) |
| 飛行模擬 | [Aerofly FS 4](https://www.youtube.com/watch?v=FaJWe0f-ozA) | 1:33 | 查不到製作說明 |
| 飛行模擬 | [DCS 2026 and Beyond](https://www.youtube.com/watch?v=LikrhlACyiI) | 6:10 | 年度大片，商標開場，四段，片尾感謝字幕後再揭露新機剪影。[Stormbirds](https://stormbirds.blog/2026/01/30/dcs-world-2026-and-beyond-breaking-down-the-reveals-and-surprise/) |
| 飛行模擬 | [DCS F-4E 上市](https://www.youtube.com/watch?v=6b6DKfTsc7c) | 2:41 | 同一產品的[公布預購影片](https://www.youtube.com/watch?v=VO9mDV7ZkVk) 12:08 |

兩點推論〔判斷〕：

- DCS 能用商標開場、講六分鐘，因為觀眾本來就在等。我們沒有這個本錢，該學的是 90 秒等級的那幾支。
- 這些例子的標題與報導都在賣風景、任務、機種或新內容。我沒查到用「冷艙啟動」當整支主線的官方預告（只查了幾次，不能說沒有）。《甦醒》的題材本身可能就是特色。

### 2.4 微軟飛行模擬怎麼做

負責人 Jorg Neumann 說〔來源〕[Press Start](https://press-start.com.au/?p=127487)：

- 常有人問預告是不是真的遊戲畫面。答案是坐在電腦前錄自己在做的事，「沒有別的」。
- 他寫腳本，再**直接在模擬器裡做分鏡**，作曲家一路參與討論。

「這真的是遊戲嗎」是連微軟都要回答的問題。《甦醒》的主張更難相信（是一個網頁），更需要證據。〔判斷〕

## 3. 實機演示怎麼拍

### 3.1 鏡頭運動與畫面

- Lieu 用手把不用滑鼠，因為比較不會突然甩動；他看重的是能多平滑。需要時用除錯工具壓低輸入、固定機位、開自由鏡頭。〔來源〕[PC Gamer](https://www.pcgamer.com/the-art-of-making-effective-game-trailers)
- 但在 Riven，他堅持不用「成品裡做不到」的自由鏡頭，因為從玩家眼睛看更投入。〔來源〕[Riven](https://www.derek-lieu.com/blog/2024/7/21/riven-remake-launch-trailer)
- 同一招可以做得很細：《Arizona Sunshine 2》14 秒的開場全在遊戲裡錄，拍了至少 60 次，遊戲用半速跑，之後再加速，讓手和頭的動作自然。〔來源〕[製作記](https://www.derek-lieu.com/blog/2024/4/21/arizona-sunshine-2-launch-trailer)
- Kert Gartner（談 VR）：頭不是攝影機，純第一人稱晃動會讓人不舒服，要混用不同鏡位。〔來源〕[MoguraVR 報導 GDC 2018](https://www.moguravr.com/?p=70265)

### 3.2 讓操作看得懂

- 像演舞台劇給最後一排看：動作要大、清楚、有戲。快剪裡清楚最重要。〔來源〕[Capture for the Backseats](https://www.derek-lieu.com/blog/2019/11/25/capture-for-the-backseats)
- 動作要拍到**開始**；不要等手已經揮過去才切入。〔來源〕[GTA VI 評論](https://www.derek-lieu.com/blog/2025/5/24/gta-vi-trailer-2-review)
- 前後兩鏡的主角放在畫面相近的位置，眼睛就不用找。不好懂的動作可以做兩次。〔來源〕[Arranger 逐鏡解說](https://www.derek-lieu.com/blog/2024/4/8/arranger-reveal-trailer)

對我們的寫法〔判斷〕：**開關一鏡 = 看到是哪顆 → 動之前停 4 到 6 格 → 按下＋聲音 → 下一鏡在同一個位置亮起來。**

### 3.3 鏡頭多長

- 給人「拖著看」的商店實機片：每鏡約 3 到 5 秒。〔來源〕[最簡單的 Steam 預告](https://www.derek-lieu.com/blog/2021/4/18/the-simplest-trailer-to-make-for-your-steam-page)
- 一般預告沒有標準值，重點是**有長有短**。〔來源〕[節奏](https://www.derek-lieu.com/blog/2020/11/16/how-to-think-about-pacing-in-a-trailer)

### 3.4 介面、旁白、字幕

- 介面看用途。氣氛鏡頭要關掉干擾；〔來源〕[選畫面](https://www.derek-lieu.com/blog/2020/4/13/how-to-select-good-game-capture)。商店實機片要留著，觀眾靠它認出這是什麼遊戲。〔來源〕[Lieu](https://www.derek-lieu.com/blog/2021/4/18/the-simplest-trailer-to-make-for-your-steam-page)、[Steamworks](https://partner.steamgames.com/doc/store/trailer?l=english)
- 字卡只寫「只有你這款能說」的話。〔來源〕[字卡寫法](https://www.derek-lieu.com/blog/2020/4/19/how-to-write-trailer-title-cards-with-strong-messaging)。「你剛才看到的／是一個網頁」完全符合。〔判斷〕
- 要考慮靜音也看得懂。〔來源〕[Steamworks](https://partner.steamgames.com/doc/store/trailer?l=english)

### 3.5 錄製方法

| 做法 | 〔來源〕Unreal 官方文件怎麼說 | 對我們的意思〔判斷〕 |
| --- | --- | --- |
| 離線輸出 | 用專門的算圖佇列一格格輸出 | 我們已經一格格算圖，方向正確 |
| 動態模糊 | 快門打開的時間切成多個時間點，各算一次再合成 | 每格取 4 到 16 個子時間點平均；風扇、環繞鏡頭最需要 |
| 鋸齒 | 每次把鏡頭微微移動，多算幾次再平均 | 面板細字、跑道線可以少閃爍 |
| 預熱 | 正式輸出前先跑若干格，讓粒子、布料、累積效果穩定 | 每次切換鏡頭後先跑再錄，我們的 `SETTLE`、`WARM` 就是這個用途 |

出處：[畫質設定](https://dev.epicgames.com/documentation/en-us/unreal-engine/cinematic-rendering-image-quality-settings-in-unreal-engine)、[算圖佇列](https://dev.epicgames.com/documentation/en-us/unreal-engine/rendering-high-quality-frames-with-movie-render-queue-in-unreal-engine)。

- **去抖**：預先算圖沒有手震，要避免的是「太完美」。緩入緩出，停的時候留很小的漂移。〔判斷〕
- **景深**：這次沒找到製作人的具體說法。建議只在開關特寫用，目的是讓旁邊二十顆旋鈕退後，不是為了漂亮。〔判斷〕

## 4. 剪接與聲音

### 4.1 對音樂

- 先標出音樂的「峰」：大拍、轉折、高潮。Lieu 讓峰完整露出，不讓對白蓋住。〔來源〕[Riven](https://www.derek-lieu.com/blog/2024/7/21/riven-remake-launch-trailer)
- 靠感覺決定剪點；有些片子差兩格反而更好看。〔來源〕[剪接小抄](https://www.derek-lieu.com/blog/2024/5/5/professional-video-editing-tidbits)
- 所以「每一刀都在小節線上」（`cut101.py` 的寫法）不是壞事，但全部都這樣會變得可預期。可讓次要的刀早或晚 2 格，大拍才壓準。〔判斷〕Lieu 也提醒觀眾很快會看穿剪接規律。〔來源〕[轉場](https://www.derek-lieu.com/blog/2018/2/24/good-transitions-make-great-trailers)

### 4.2 靜默與爆發

- 典型預告配樂的順序：慢起、中等、更強、最強、**假結束的靜默**、收尾到片名、尾巴。〔來源〕[配樂教你結構](https://www.derek-lieu.com/blog/2018/4/17/how-production-music-teaches-trailer-structure)
- 「停」是音樂連同音效突然抽掉一拍，再帶著衝擊回來；清出空間後，下一下才顯得更大。〔來源〕[Rareform Audio](https://www.rareformaudio.com/blog/trailer-music-drop-vs-stopdown)（配樂公司教學文，非一手訪談）

### 4.3 環境聲與操作聲

- 錄影時關掉遊戲音樂，另外拿乾淨的原始音效，每鏡只挑最重要的聲音。〔來源〕[為什麼要有音效](https://www.derek-lieu.com/blog/2020/1/10/why-your-game-trailer-needs-sound-effects-on)
- 上升音用來累積期待，低音重擊用來強調；但遊戲預告的額外音效應比電影少，多半放在字卡和轉場。〔來源〕[音效祕訣](https://www.derek-lieu.com/blog/2022/1/17/secrets-to-trailer-sound-design)
- 聲音可以比畫面先到。他舉《沉默的羔羊》：直升機啟動聲在切換前就開始。〔來源〕同上
- 這和使用者「只用自己的飛機聲、不用奇怪音效」的決定相容：開關聲當打擊樂，APU 和引擎聲當上升音。〔判斷〕

## 5. 《甦醒》第五版現況

### 5.1 已經做對的

- 98 秒，一條清楚的主線，片頭沒有商標。
- 高潮的形狀正確：64.0 秒切到機外、燈未亮；約 64.2 到 65.1 秒幾乎安靜；約 65.2 到 65.3 秒燈與重擊一起來。〔量測〕
- 開關→結果的配對很多（電池、外部電源、航行燈、引擎）。
- 地勤的正臉是很好的「尾扣」。Cauller 說最後要亮出最怪的地方，這就是。**保留。**

### 5.2 節奏〔量測，依 `cut101.py`〕

| 段落 | 每鏡平均 | 備註 |
| --- | --- | --- |
| 0 到 27.5 秒 | 3.9 秒 | 第一次看到東西改變約在 13 到 14 秒 |
| 27.5 到 45.5 秒 | 1.6 秒 | 全片前半最快 |
| 45.5 到 64.0 秒（高潮前） | 2.6 秒 | **反而變慢**；重擊前最後三鏡是 1.8、1.8、2.3 秒 |
| 70.95 到 72.54 秒 | 0.4 秒 | 高潮**之後**才快閃 |

已定的方向是「高潮前剪接變快」，目前最快的一段在高潮後面。

### 5.3 響度〔量測，400 毫秒瞬間響度〕

| 段落 | 最大 | 平均 |
| --- | --- | --- |
| 高潮前 60 到 64.1 秒 | −9.0 | −10.0 |
| 靜默 64.4 到 65.2 秒 | −15.5 | −20.0 |
| **重擊 65.3 到 67.1 秒** | **−11.4** | −14.4 |
| 飛機環繞 67.4 到 70.9 秒 | −14.9 | −16.4 |
| 地勤 78.9 到 91.6 秒 | −8.8 | −11.2 |

全片 −13.6 LUFS、真峰值 −0.9 dBFS，符合約 −14 的要求。問題在分配：**重擊比它前面的鋪墊小約 2.4 LU**，之後的環繞又掉下去。

## 6. 具體建議（依重要程度）

都沿用已定的字卡文字與順序、開機順序、結尾正臉、配樂、只用自己的聲音。標「要問使用者」的會碰到已定內容。

### 1. 把「未實作」移出畫面

- **哪一段**：20.3 到 23.9 秒（螢幕亮起）、59.9 到 61.7 秒（座艙全景）、72.1 到 72.5 秒（快閃）。
- **看到什麼**〔量測〕：第 22 秒清楚看得到紅字「MAP NOT AVAIL」、「FMS 地圖未實作」、DME「未實作」、「尚未設定」。第 60.8 秒還有兩塊「DCDU 未實作」。
- **改什麼**：20.3 秒那鏡改拍單一螢幕亮起（姿態儀，或引擎儀表的 XX 變數字），不拍導航螢幕。59.9 秒改窄構圖，只留姿態儀與引擎儀表，或從椅背後拍，讓導航螢幕小到讀不出來。**用構圖避開，不要塗掉**；塗掉等於假裝有做。
- **為什麼**：這是「螢幕醒來」的情緒點，觀眾卻先讀到「未實作」。
- **支持**：HANDOVER 影片段落「時間」一列已決定要避開；Lieu：無關主意的東西都拿掉（[選畫面](https://www.derek-lieu.com/blog/2020/4/13/how-to-select-good-game-capture)）。

### 2. 讓「是一個網頁」有畫面證據（要問使用者）

- **哪一段**：72.5 到 78.9 秒（白天飛機＋兩張字卡）。
- **改什麼**：「你剛才看到的」之後，座艙畫面縮小，露出瀏覽器視窗與網址列，再疊「是一個網頁」；接 2 到 3 秒真的在網頁上按一顆開關。桌機瀏覽器錄就好。若要說是手機，必須真的由手機錄。
- **為什麼**：〔量測〕目前全片沒有一格是瀏覽器或有人在操作，最大的主張只有文字。一般人可能當成口號。
- **支持**：桜井建議小型作品早點給看實際畫面（[AUTOMATON](https://automaton-media.com/articles/newsjp/20240131-280768/)）；Steam 建議給看「玩家會做什麼、從什麼視角」（[Steamworks](https://partner.steamgames.com/doc/store/trailer?l=english)）；Neumann 連微軟都被問是不是真的（[Press Start](https://press-start.com.au/?p=127487)）。「縮進瀏覽器」這個手法是〔判斷〕。

### 3. 拿掉高潮後的四個 0.4 秒快閃

- **哪一段**：70.95 到 72.54 秒。
- **看到什麼**〔量測〕：金色陽光的飛機之後，跳回深藍夜色的噴口、儀表、風扇、座艙，再跳到白天。儀表那格寫著 **1 號引擎 N2 0.0、EGT 20**，但劇情裡兩具引擎都開了。飛機迷會看到「引擎熄了一具」。
- **改什麼**：最省事是刪掉，把約 1.6 秒給前一鏡的環繞，讓高潮多停一下。想留快閃，就移到第 60 到 64 秒，並用兩具都運轉的儀表。
- **為什麼**：高潮後需要喘息，不是倒帶；而且時間與狀態都不連貫。
- **支持**：Lieu：小高峰要和剛才的事有關，否則像離題（[上升線](https://www.derek-lieu.com/blog/2018/9/16/the-trailer-line-of-rising-action)）；高潮後留時間呼吸（[節奏](https://www.derek-lieu.com/blog/2020/11/16/how-to-think-about-pacing-in-a-trailer)）。

### 4. 高潮前真的加快

- **哪一段**：61.7 到 64.0 秒，燈光面板一鏡 2.3 秒。
- **改什麼**：拆成四個大特寫：滑行燈、左落地燈、右落地燈、閃光燈。長度約 0.7、0.6、0.5、0.45 秒，每鏡一顆、一聲，越來越短；接著維持現在的安靜和重擊。實際順序以本站流程為準。
- **為什麼**：〔量測〕現在重擊前是越剪越長。整面約二十顆旋鈕一起入鏡，看不出動了哪幾顆。
- **支持**：HANDOVER「高潮前剪接變快，重擊前先安靜」；Lieu 把音效當打擊樂（[音效](https://www.derek-lieu.com/blog/2020/1/10/why-your-game-trailer-needs-sound-effects-on)）。秒數是〔判斷〕。

### 5. 重擊要比鋪墊大：壓低前面，不推高後面

- **哪一段**：60 到 71 秒的混音。
- **改什麼**：60 到 64 秒配樂降約 3 到 4 dB；重擊不動或只加 1 dB，注意真峰值已到 −0.9；67 到 71 秒的環繞提高約 2 dB，讓高潮撐住再放鬆。
- **為什麼**：〔量測〕重擊最大 −11.4，鋪墊最大 −9.0。壓低前面也符合「音量不可突然變大」。
- **支持**：高低要對比（[PC Gamer](https://www.pcgamer.com/the-art-of-making-effective-game-trailers)）；先清空再落下（[Rareform](https://www.rareformaudio.com/blog/trailer-music-drop-vs-stopdown)）。dB 數是〔判斷〕，要用耳機和手機喇叭各聽一次。

### 6. 前 10 秒要有事發生

- **哪一段**：0 到 13 秒。兩個機外靜態鏡（5.9＋3.6 秒）加全黑座艙，〔量測〕第一次有東西改變在 13 到 14 秒。
- **改什麼**：拿掉起落架鏡（5.9 到 9.5 秒，剛好兩小節，拍子不會亂），音樂也少兩小節。「它還在睡」提前到約 6 秒，按電池提前到約 10 秒內。省下的 3.6 秒給建議 2。
- **為什麼**：慢是對的，但慢要帶著疑問。
- **支持**：不到 10 秒（[Steamworks](https://partner.steamgames.com/doc/store/trailer?l=english)）；冷開場 5 到 10 秒、要有問題（[開場](https://www.derek-lieu.com/blog/2019/10/2/editing-an-engaging-trailer-opening)）。反面證據：冷開場不是必須（[Cold Open](https://www.derek-lieu.com/blog/2018/9/29/the-cold-open)）。所以排第六。

### 7. 開關特寫再近一點，結果再大一點

- **哪一段**：29.3 秒（航行燈）、41.9 秒（防撞燈，只有 0.9 秒）、33.8 秒（APU），以及 42.8 到 44.1 秒的防撞燈結果。
- **看到什麼**〔量測〕：同一塊面板用相近構圖出現四次，扳動的那顆只佔畫面一小塊。42.8 秒那鏡抽 11 格，紅燈只在 2 格出現，而且是機腹下幾個像素，靜止看幾乎看不到。
- **改什麼**：每鏡只留一到三顆，其餘用景深或壓暗；動之前停 4 到 6 格。防撞燈改拍機腹近景，或拍地面被紅光掃過，並讓第一次閃光落在切換後 2 到 4 格。下一鏡的燈放在同一個畫面位置。
- **支持**：「扳這個桿，那扇門就開」（[選畫面](https://www.derek-lieu.com/blog/2020/4/13/how-to-select-good-game-capture)）；眼睛少移動（[Arranger](https://www.derek-lieu.com/blog/2024/4/8/arranger-reveal-trailer)）。景深與格數是〔判斷〕。

### 8. APU 鏡頭換背景

- **哪一段**：35.6 到 38.3 秒。
- **看到什麼**〔量測〕：最亮、最搶眼的是背景的白機身紅尾翼飛機，不是我們的 APU 排氣口；它的引擎上讀得到紅底「LEAP」字樣，那是真實引擎產品名。
- **改什麼**：移走背景飛機或換角度，讓排氣口佔畫面三分之一以上，熱浪對著機場燈光。背景機若還要出現在別處，拿掉 LEAP 字樣。另外第 22 秒面板上有「Airbus A320 Family」文字銘牌；它不是商標圖案，算不算「不能出現」請使用者決定，建議 1 的窄構圖會順便避開。
- **支持**：HANDOVER 要 APU 特寫看得到熱浪、不出現商標；Lieu「主意要看得懂」。

### 9. 「叫醒它」提前到按電池之前（要問使用者）

- **哪一段**：32.5 秒的字卡。
- **為什麼**：〔量測〕這時電池、外部電源、螢幕、慣導、航行燈都開了，飛機已被叫醒約 19 秒，字卡才說「叫醒它」。
- **改什麼**：「它還在睡」→「叫醒它」→電池，字卡順序不變。原位置留給 APU 的啟動聲，聲音比畫面早半拍。
- **支持**：先說再給看是 Lieu 列的基本模板（[模板](https://www.derek-lieu.com/blog/2020/3/1/simple-game-trailer-templates)）；聲音先到見[音效祕訣](https://www.derek-lieu.com/blog/2022/1/17/secrets-to-trailer-sound-design)。適不適合這裡的音樂是〔判斷〕，要試剪。

### 10. 正臉出現時試一版「音樂抽掉」

- **哪一段**：約 88 到 91.6 秒，臉已轉正並停住。
- **改什麼**：臉完全轉正時音樂停約 1 秒，只剩風聲或遠處引擎，再接「我們很認真」。與現版各做一支給使用者比。
- **為什麼**：〔量測〕這段到片尾是全片最響之一（最大 −8.8）。反差笑點在安靜中可能更準。
- **支持**：Button 可以是笑點（[上升線](https://www.derek-lieu.com/blog/2018/9/16/the-trailer-line-of-rising-action)）；重要的最後一鏡（[Cauller](https://gamedeveloper.com/business/launch-trailers)）。「抽掉音樂更好笑」是〔判斷〕。

### 11. 片尾分兩頁

- **哪一段**：91.6 到 98 秒，一頁六秒多，放了標語、網址、三行聲明、兩行署名。
- **改什麼**：第一頁約 3 秒只有「我們很認真」、網址、「免費・不用安裝・手機就能開」；第二頁約 4 秒放聲明與署名。內容一字不少。
- **支持**：〔判斷〕，沒找到合適來源。

### 12. 另剪兩支短的

- **30 秒版**：第 1 秒就是全燈亮起，退回「它還在睡」，四個開關，「是一個網頁」，網址。
- **6 到 10 秒循環**：按電池→面板亮，靜音也看得懂。
- **支持**：《空戰奇兵 7》把機體介紹縮到 30 秒，好看也好傳（[Fami 通](https://www.famitsu.com/news/201901/22170777.html)）；觀眾可能靜音（[Steamworks](https://partner.steamgames.com/doc/store/trailer?l=english)）。短版也要帶音樂署名與「逐格算圖」標示。
- 主片維持慢開場，把「第一秒就抓人」交給短版，是我建議的折衷。〔判斷〕

## 7. 建議的執行順序

| 批次 | 內容 | 要重新算圖嗎 |
| --- | --- | --- |
| 先做 | 3（刪快閃）、5（混音）、6（刪起落架鏡）、10（試聽版）、11（片尾） | 不用，或只多算環繞鏡尾 1.6 秒 |
| 再做 | 1、4、7、8（重拍約 8 到 10 個短鏡） | 要 |
| 先問 | 2、9，以及 22 秒的文字銘牌 | 2 要另外錄瀏覽器 |
| 最後 | 12（短版） | 不用 |

建議 3 刪去的 1.6 秒若改給環繞，片長不變；建議 6 省 3.6 秒，建議 2 用掉 2 到 3 秒，合計仍約 98 秒。

## 8. 查不到或沒做到的

- 日本製作人談 PV 開頭秒數、對音樂剪接的一手訪談：查不到。
- 微軟飛行模擬 2024、X-Plane 12、Aerofly FS、DCS 官方預告的鏡頭工具與輸出設定：查不到。
- Lieu 的 GDC 演講《Capturing Great Footage for Game Trailers》只看到[簡介](https://www.gdcvault.com/play/1025079)；值得有人直接看。
- 「陌生人看完會不會相信是網頁」沒有資料能回答。最便宜的做法是找三位沒看過的人看第五版，問：這是什麼？在哪裡可以玩？你從第幾秒想滑掉？
