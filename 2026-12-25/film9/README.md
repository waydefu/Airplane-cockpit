# 預告片第九版（3 分 24 秒）的工具

第八版的做法與坑在 `../film8/README.md`，這裡只寫不同的地方。使用者 12/25 要加的：地勤完整流程、新燈光與星芒、會亮的指揮棒、起飛引擎聲與抬頭、標誌動畫重做「展現我們的視覺技術」。

## 還要改的（使用者看過第九版小檔後，12/25 13:30 起）

使用者的原話：

> 开头那个冷仓看不见啊，你用英文好了。还有跑道上开灯那一段，用之前那种动的音效。然后起飞的时候，确认一下是开哪几种灯。如果起飞的话，只有开一种灯。跑道上开完之后，可以再关掉其他种，只留一种。
>
> 顺便做一下英文版
>
> 那个洞就很像那种什么电影里面开大灯会有的那种声音，那种拉电闸的声音，开头也用那种。

（「动」「洞」是語音輸入的「咚」。）

1. **開頭標題**：現在 0 到 1.6 秒拍的是「冷」字的局部特寫，認不出是字，又太暗、太短。改成整個英文 **COLD & DARK** 結霜的大字，一眼看得清楚，停留約 3 秒。建議：全黑→「咚」一盞大燈從側面打亮字→字留住→燈滅，溶接到斷電的飛機。要改 `logo9/stage.mjs` 的 `state("dead")`（鏡頭 `eye`／`at`）與大字 `big`（字形由 `glyphs.py` 產生，`COLD&ARK` 已經在 `glyphs.json`），`edit9.py` 的 `sleep` 往後移（鏡頭有 7.2 秒，夠用），第一句無線電在 2.9 秒，可以疊在標題尾巴上。
2. **「咚」**：電影裡拉下電閘、整排大燈亮起的聲音：金屬扳動的喀、接著很厚的一聲咚、房間的迴響，最後一點點電流嗡聲。用在兩處：開頭標題亮起、跑道上全部的燈亮起（`HIT`＝133.702 秒）。現在的重擊在 `mix9.py` 的 `bass()`，只有低音，手機喇叭聽起來不像「咚」；實測 200 到 900 Hz 只比第八版大 1 dB。自己合成，不找別人的錄音。這是使用者指名要的電影音效；**座艙按鍵聲仍然只用網站現有的錄音**。
3. **起飛開哪些燈**：查過了，真機起飛不是只開一種。進跑道開頻閃燈；收到起飛許可、開始滾行時開落地燈（FAA AIM 4-3，見 REFERENCES 第 15 節），A320 的 NOSE 同時轉到 T.O；航行燈與防撞燈一直亮。鼻輪上的燈在起落架收起時自己熄滅，之後看得到的大燈只剩落地燈。使用者說的條件是「如果起飛只開一種燈」才關掉其他的，這個條件不成立，所以片子**維持現在的拍法**。已在對話裡回答使用者；他若仍要只留一種，再照他的意思。
4. **英文版**：另外輸出一個檔。字幕用 `voice/lines.json` 的英文原句，時間地點、片尾、數字卡全部英文，標誌的大字改 COLD & DARK。網站的介面只有繁體中文，英文版片尾要寫明（例：Website in Traditional Chinese）。片尾的誠實標示也要翻：以本站 3D 引擎預先算圖／非 Airbus 官方產品、非經認證的飛行訓練設備／起飛與爬升由示範程式操作，還不能自己駕駛。

**四點都做了（12/25，下一個聊天）：**

| 點 | 做法 |
| --- | --- |
| 開頭標題 | `stage.mjs` 的 `state("dead")`：全黑 0.5 秒→後上方兩盞大燈與前側燈同時亮→結霜的 COLD & DARK 整行留住 3 秒→燈滅，`sleep` 從 3.4 秒溶接進來。中英文版共用同一組圖；舊的局部特寫留在 `deadOld` |
| 咚 | `mix9.py` 的 `breaker()`：扳動的喀→鐵的一聲→大廳迴響→120 Hz 電流嗡聲，全部用正弦波與雜訊合成。用在 `TITLE`（0.5 秒）與 `HIT`（133.702 秒，配樂同時讓開 0.2 秒），標題燈滅時有很小的一聲。量到的：200 到 900 Hz，跑道那一聲比其他聲音大 9.5 dB。**沒有人聽過** |
| 起飛的燈 | 維持原樣 |
| 英文版 | 環境變數 `FILM=en`：`cards-en/`、`voice/lines-en.json`、`logo8.js` 的英文片尾、結尾標誌的大字也是 COLD & DARK（中文版是「冷艙」）。聲音兩版相同 |

**流程檢查後再改的（12/25，六人檢查，三人質疑；小檔已重做）：**

| 原本的錯 | 改法 |
| --- | --- |
| 23 秒與 27 秒的螢幕是紅的 | IRS 還沒校準時真機也是紅的，但剪在姿態出現的前一格。拿掉 `pfdon`，`pfd` 從姿態出現後開始（`MARK["ATT"]=1.65`） |
| 換鏡頭閃一格黑 | 有些鏡頭的第 0 張是黑的，`picture9.py` 從第 1 張開始 |
| 門關上時沒有樓梯 | `door` 改在 `ground9.mjs` 拍，樓梯還靠著；`away` 從離開的 0.86 開始，看得到車子倒退 |
| 還沒說準備好就在推 | `ready` 提前，加上地勤問、機長答煞車已放開（`brakes`、`released`） |
| 滑行與起飛時 APU 還開著 | `inside9.mjs` 先關引氣與 APU |
| 上跑道後燈全暗 | `r.lamps("taxi")`：滑行燈、轉彎燈、頻閃燈先亮，落地燈與 T.O 在 `HIT` 才亮 |
| 起飛許可的複誦不完整 | 新的 `roger`；`lineup` 不用了，直接給起飛許可 |
| 05:05 在松山宵禁內 | 第二個時間字卡只留地點 |
| 沒電時聽得到無線電 | `call2` 移到兩顆電池都接上之後 |
| 起飛後是地面席在說話 | `bye` 改用塔台的聲音 |
| 左翼尖的燈看起來是白的 | `picture9.py` 的 `red()` 補上紅色光暈 |
| 機翼掃過裝載機與操作員 | 網站也有的錯：分支 `claude/clear-wingtips`，PR #99。**沒合併以前，要用那條分支拍** |

配樂照使用者的意思不再壓低，引擎聲照放。拔線後電源車還留在機頭旁是網站的事，`fly9.mjs` 拍後推時把它移開（`gpu:false`）。沒有改的：PFD 沒有飛行指引的綠線。語音用 `voice/say9.py`、`voice/radio9.mjs` 重做，模型和網站的 `scripts/build-atc.mjs` 相同。

**#99 到 #103 上線後重拍（12/25 晚上，用 main `f75278e` 拍，小檔 v9c）：**

| 改了什麼 | 做法 |
| --- | --- |
| 後推前的順序跟網站一樣（#101） | 關外部電源、拔線、三個號誌開關 → 拖桿、拖車、插銷、翼尖人員 → 請求與核准後推 → 耳機員說地面淨空 → 防撞燈 → 收輪擋 → 放停留煞車 → 推 |
| 新的鏡頭 | `fly9.mjs` 的 `clear`、`chocks`（輪擋消失的那一刻，人剛好擋在鏡頭與輪子之間）；`inside9.mjs` 的 `brk`。`beacon` 改在 `confirmPush` 拍，拖車已經在 |
| 拿掉的鏡頭與台詞 | `walk`；`ready`、`brakes` |
| 新的台詞 | `allclear`、`chocksoff` 直接用網站 `public/audio/crew/` 的 `confirmpush-2`、`chocks-2` |
| 重拍的 | `ground9.mjs` 全部、`stand9.mjs cable`、`fly9.mjs` 從登機到 `litgo`；座艙其他鏡頭與起飛沿用 |

片子沒有拍到網頁的按鈕，所以 #103 的介面不影響它。小檔的標誌圖在 `brand640-zh/`、`brand640-en/`，用 `LOGOS` 指定。

**使用者看過 v9c 後要的（12/25 深夜），原話在 #25 之外只記在這裡：開電源要震撼、整片面板一起亮；慣導要從錯誤轉到正常；引擎、噴氣、熱浪要強（遊戲也要）；機身反光與地面質感（遊戲也要）；跑道開燈要重低音並停幾秒**

| 段落 | 做法 |
| --- | --- |
| 開電源 | `inside9b.mjs` 的 `extpress`（按 EXT PWR）→ `power`：整片面板在 `POWER`＝S(1) 同一格亮起，泛光燈一起開；配「咚」與低音 |
| 慣導 | `align`：機長的螢幕從全紅的 SPD、ATT、ALT 到都正常，幾十秒的校準縮成 5 秒 |
| 跑道開燈 | `line` 拍 11 秒：暗半秒、安靜 → `HIT` 低音與燈 → 停 4.5 秒。拿掉 `behind`、`caplit` |
| 引擎聲 | `mix9.py` 的 `LV` 提高約 3 到 4 dB |
| 先暗再亮（使用者看過試看片後要的） | `power` 先暗 .75 秒；`pfdark`：螢幕全黑 → 紅字跳出；`navR`、`navG`：翼尖先暗 → 紅燈、綠燈亮 |
| 紅綠燈的顏色 | 網站近看時燈是過曝的白色，紅與綠的光暈是 `picture9.py` 的 `tip()` 後製加上的 |
| 拿掉的 | `stairs`、`screens`、`pfd`、`cabin`、`nav` |

機身反光、地面、熱浪在網站上另開 PR（分支 `claude/shiny-skin`、`claude/strong-engines`），好了以後所有機外的鏡頭要重拍。

先給使用者看小檔；說可以才拍 1080p（`film/out9.sh`，中英各跑一次）。**公開發布要使用者另外說可以。**

## 從空的機器開始

    git clone https://github.com/waydefu/Airplane-cockpit site        # main，六項 12/25 都上線了
    git -C site worktree add ../notes origin/backup/notes
    bash notes/2026-12-25/film9/setup.sh site film9                    # 約 1 分鐘：音樂、字型、three.js、語音
    (cd site && python3 -m http.server 8172 --bind 127.0.0.1 &); cd film9
    export REEL_URL=http://127.0.0.1:8172/ SITE=site
    node film/logo9/bake.mjs                                           # 標誌要用的飛機外形
    bash film/reshoot.sh 640 clips; bash film/inside.sh 640 clips; W=640 OUT=clips node film/inside9b.mjs; W=640 OUT=clips node film/stand9.mjs
    W=640 OUT=clips node film/stand9.mjs face                          # 結尾的正臉，要自己一個人拍
    W=640 OUT=clips node film/inside9.mjs                                              # 再跑一次：inside9b 會蓋掉其中三個開關的鏡頭
    bash film/logo9/both.sh 640 8                                      # 標誌，中英各一組：brand640-zh/、brand640-en/
    HD=clips/ LOGOS=brand640-zh/ bash film/draft.sh out/draft-zh.mp4
    SOUND=0 FILM=en CARDS=cards-en/ HD=clips/ LOGOS=brand640-en/ bash film/draft.sh out/draft-en.mp4

先裝 `pip install numpy scipy pillow fonttools`。

`setup.sh`、`fly9.mjs`、`inside9b.mjs`、`cards9.mjs`、`bake.mjs`、標誌的一張圖都在空的資料夾實際跑過；上面整串 640 寬的 12/25 從頭跑過。正式版把 640 換成 1920（機外兩路同時約 75 分鐘，每秒約 1 到 1.5 張），標誌用 20 次取樣，鏡頭放 `mixfull/`、標誌放 `brand1920-zh/` 與 `brand1920-en/`，跑 `film/out9.sh`，再跑 `SOUND=0 FILM=en bash film/out9.sh`。舊機器上已經算好的 1920 鏡頭（3.3 GB）沒有備份，要重拍；先用 640 給使用者看過再拍正式版。

## 其他說明

第九版小檔是用六個 PR 合在一起的本機版拍的。12/25 都上線了（完整流程是 #97），用 main 拍。公開發布要使用者另外說可以。72 ＝ 75 個控制器扣掉 3 個還沒實作的（`ap1` 與兩支推力手柄）。

| 檔案 | 做什麼 |
| --- | --- |
| `film/fly9.mjs`、`ground9.mjs`、`stand9.mjs` | 機外、地勤、停機位的鏡頭，共 59 個。`REEL_URL=網址 bash film/reshoot.sh 1920 資料夾` 全部重拍，兩路同時，1920 寬約一小時；`node film/fly9.mjs test 名稱…` 只拍三張看構圖 |
| `film/inside9.mjs`、`inside9b.mjs` | 座艙的鏡頭，要另外給 `SITE`（網站資料夾）。`film/inside.sh` 重拍第九版新增的七個，其餘沿用第八版 |
| `film/edit9.py`、`sfxplan9.py`、`sfx9.mjs`、`mix9.py`、`picture9.py` | 剪接表、機器聲、混音、合成畫面。配樂照整拍加長到 3:24（`longer.py`），強拍是 `S(k)=13.69+6k` 秒：燈全亮 S(20)、標誌 S(29)、片尾 S(30) |
| `setup.sh` | 在新機器上備好資料夾 |
| `film/draft.sh` | 640 寬的小檔。環境變數 `HD` 是鏡頭資料夾，`LOGOS` 是標誌圖片資料夾 |
| `film/logo9/` | 標誌動畫：自己寫的著色器，溼地面、霧、結霜、星芒、機身化成標誌。沒有放模型與 three.js：先用 `bake.mjs` 從網站取出飛機的三角形，再把 three.js 0.186.1 的 `three.module.min.js`、`three.core.js` 放進 `logo9/three/`。`all.sh 寬 取樣數 資料夾` 全部算圖，`join.py` 接起來，`tail.sh` 只重算後半 |
| `cards/` | 塔台字幕與時間地點 |

踩過的坑：

- AAC 80k 會讓峰值衝過 0 dBFS（實測 +1.9）。先過限幅器再用 96k，壓完重量：峰值 −1.3 dBFS，響度 −14.1 LUFS。
- `text.mjs` 只能寫進 `logoNNN/text` 再 `join.py`；直接寫進成品資料夾會蓋掉底圖。
- 三顆大燈要從正前方拍，稍微偏就會被鼻輪燈擋住一顆。
- 溼地面的倒影會蓋過下面的小字，字出現時倒影要淡掉（`calm`）。
- 標誌先算 20 次取樣的平均，邊緣才不會閃。

沒有人聽過完整版，只有機器量過。

## 12/26：機外鏡頭換成新的外觀

- 機身反光、地面質感（#107）與翼尖燈（#105）上線後，機外 50 個鏡頭與座艙往外看的 4 個（`capline`、`cap`、`cap2`、`capup`）全部重拍，640 寬。拍的是 PR #108 的版本：沒有它，夜裡朝航廈的五個鏡頭（`clear`、`fuel`、`hot`、`pushA`、`tip`）地面整片死白。
- `navR`、`navG` 不再後製加光，`picture9.py` 的 `tip()` 已拿掉。
- 聲音沒有換：片中的引擎聲還是 #106 之前的。使用者對新的引擎聲沒有認可，定案後要重跑 `sfx9.mjs` 與 `mix9.py`。
- `tools/night-ground.mjs`：打開網頁，拍乾地夜晚、雨夜、傍晚的機翼、機尾、正前方。
