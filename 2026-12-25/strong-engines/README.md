# 引擎聲與熱浪加強：改前、改後

分支 `claude/strong-engines`。沒有人聽過，真機沒看過；以下都是軟體繪圖與錄下來的數字。

## 熱浪（每張：左改前、右改後；上白天、下晚上；同一鏡位、同一時刻、中畫質）

| 檔案 | 內容 |
| --- | --- |
| `stand-apu.jpg` | 停機位，APU 排氣口 |
| `push-side.jpg`、`push-rear.jpg` | 後推，引擎正後方的側面近拍、從後面看 |
| `taxi-side.jpg`、`taxi-rear.jpg` | 滑行 |
| `roll-side.jpg`、`roll-rear.jpg`、`roll-wide.jpg` | 起飛滑跑 |

後面全黑的地方看不到熱浪，因為只有彎折的背景，沒有另外畫霧。

## 聲音（每段 28 秒，錄自頁面實際輸出，已含限幅器）

| 檔案 | 內容 |
| --- | --- |
| `before-outside.mp3`、`after-outside.mp3` | 機外，慢車到起飛 |
| `before-cockpit.mp3`、`after-cockpit.mp3` | 座艙內，同上 |
| `before-start.mp3`、`after-start.mp3` | 啟動 |

`measured-before.json`、`measured-after.json`：各位置、各階段、各層的響度、頻段與峰值。`frame-times.txt`：幀時間（8002 是改前，8003 是改後）。`tools/`：錄音、量測與拍照的程式。
