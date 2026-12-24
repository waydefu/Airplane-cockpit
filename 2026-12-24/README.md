# 工作暫存區裡留下來的工具與研究

2026-12-24 從舊機器的暫存資料夾整理出來。這些都不是網站的一部分；網站的程式、文件和測試在 `main` 與各功能分支。

| 資料夾 | 內容 | 原本的名稱 |
| --- | --- | --- |
| `film` | 98 秒宣傳片「甦醒」第五版：拍攝、調色、剪接、配樂的程式，發佈文案，影片專用的程式補丁 | `film`、`filmsrc` |
| `sound-research` | 真機聲音的研究報告與量測程式 | `sfx` |
| `sound-levels` | 各位置音量該多大聲的研究與計算 | `sfx-db` |
| `sound-space` | 空間感（方向、距離、殘響、遮擋）的研究與計算 | `sfx-space` |
| `sound-tools` | 錄下網站的聲音、比較兩個版本 | `snd-tools` |
| `exterior-research` | 機外燈光與外觀的研究與量測 | `ext` |
| `sky` | 選雲的種子、比較雲圖的小程式 | `sky`、`sky2` |
| `ground-texture` | 停機坪地面貼圖壓縮品質的比較 | `bake` |
| `browser-pool` | 一次跑多項瀏覽器測試 | `pool` |
| `reviews` | 三次程式審查確認的問題與重現程式 | `glassreview`、`sndreview`、`tabreview`、`review1` |
| `page-tools` | 拍畫面、量下載量、量速度的零散小程式 | 暫存區根目錄、`glasspix`、`tabpix`、`scr` |

## 怎麼跑

程式彼此用舊的資料夾名稱互相找檔案，所以先還原排列：

    bash layout.sh <Airplane-cockpit 的 git 資料夾> <新的工作資料夾>
    export A320_WORK=<新的工作資料夾> NODE_TOOLS=<放 node_modules/playwright 的資料夾>

`layout.sh` 會用 `git worktree add` 取出 10 個舊版本，需要先 `git fetch origin`（含各分支），用完以 `git worktree remove` 清掉。

- `A320_WORK`：工作資料夾，程式裡的本機路徑都換成了它。
- `NODE_TOOLS`：裝有 Playwright 的資料夾。
- Python 3 加 numpy、scipy、Pillow、opencv-python-headless；影片與聲音另要 ffmpeg。
- 開網頁的程式要先有網站在跑：`python3 -m http.server <埠> --bind 127.0.0.1`，在該版本的資料夾裡執行。埠：8126＝`step7`，8131＝`filmsrc`，8138＝`snd-base`，8139＝`snd`，8128／8129＝玻璃的新舊版。

## 要知道的事

- 這些是當時的工具，照原樣保存，只換了路徑。整理後檢查過語法，並試跑了約 20 支不需要瀏覽器的計算程式；**開瀏覽器、錄音、剪片的程式整理後沒有重跑（`NOT_RUN`）**。
- 錄音、圖片、影片、下載的文件都不在這裡。讀錄音的程式要先依報告裡的連結重新下載。
- 報告裡的行號是研究當時的版本（`15a6609`，聲音部分另有 `claude/sound-engines`），之後的程式會不同。
- 程式沿用專案的 GPL-2.0 授權。

**`film-research/`**（12/24 晚上）：遊戲 PV 與演示影片（`game-pv.md`）、電影預告（`movie-trailer.md`）、文案與三套試寫（`copy.md`）。都附來源，也都有《甦醒》第五版的改法。影片只看畫面、量響度，沒有人聽。`game-pv.md` 說 20.3 秒看得到「MAP NOT AVAIL」，核對過，實際約從 22 秒起。
