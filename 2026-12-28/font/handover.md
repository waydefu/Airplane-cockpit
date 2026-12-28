# 手機中文字型：交接

分支 `claude/phone-chinese-font`，工作目錄 `WORK/g4`，commit `fbd1bda`。從 347458a 開出，#125 還沒併入。**未完成、未推送**，沒有寫 PR 文字。
圖、腳本、紀錄都在 `WORK/round1/cockpit/font/`。

## 原因

自動檢查的機器沒有中文字型，中文畫成方框，每個字比較窄。使用者的手機有字型，一個字佔一整格，所以同一句話會多一行。
在本機重現「沒有字型」：`FONTCONFIG_FILE=WORK/round1/cockpit/font/nofont.conf`。文泉驛、Unifont、IPA Gothic 都要排除，少一個就和有字型一樣。

## 會壞的地方

說明卡（1 號引擎左側風扇罩）加離場列，沒有字型 → 有字型：

| 大小 | 卡片高度 | 離場列高度 | 卡片上緣 | 結果 |
| --- | --- | --- | --- | --- |
| 360×640 | 164 → 184 | 80 → 101 | 314 → 273 | **蓋住引擎約 16 px，測試失敗** |
| 360×740 | 164 → 184 | 80 → 101 | 349 → 308 | 同樣高 41 px；沒有量引擎 |
| 393×851 | 164 → 184 | 80 → 80 | 460 → 440 | 這一項測試通過 |
| 412×915 | 164 → 184 | 80 → 80 | 524 → 504 | 沒有量引擎 |
| 橫放五種 | 184 → 204 或 223 | 80 → 80 | 高 20 或 39 px | 看過其中三種的圖（740×360、780×304、915×412），引擎看得到 |

最長的卡片（衝壓空氣渦輪）有字型時，360 寬要 5 行，高 204 px。
圖：`before-none-card-*.png`、`before-font-card-*.png`，各九種大小；橫放對照 `sheet.png`。

全部頁面的普查只跑了有字型的一半（`survey-font.txt`、`font-survey.json`、`font-pages/`）。沒有字型的一半停掉了，所以**還不能說哪些是字型造成的**。清單裡很多是量法的誤報，例如按鈕下面的小字、捲到一半的頁面。值得先看：

- 系統面板的「等旅客、行李、餐點與加油…」寬度被切掉。
- 「關閉逐步引導」按鈕在一種大小變兩行。
- 360 寬時，引導有 3 句要三行，引導列最高 100 px；其他大小最高 79 px。

## 改了什麼（還沒用瀏覽器測試確認）

- 直放而且高度 700 以下：說明卡開著時，離場列不顯示「示範程式操作」那一行，關掉卡片就回來。自己滑行時不變（`styles.css`）。
- 「地勤撤離車輛、關閉艙門、拔除電源線」改成「地勤撤車、關艙門、拔電源線」。兩個單元測試跟著改字。
- 字沒有變小。
- 只有參考價值：`after-font-card-barred.png` 和 `after-font-card-phone.png` 是 06:41 之後拍的，照規定不算檢查。圖裡 360×640 的卡片上緣在 301，修改前量到的引擎最低點是 289。

## 還沒做

- 用瀏覽器測試確認上面的修改。
- 普查的另一半與比對。
- 自動檢查的字型，以及 PR 文字。

## 自動檢查的字型：建議（還沒加、還沒試）

在手機版面的工作裡，安裝瀏覽器之前加：`sudo apt-get update && sudo apt-get install -y --no-install-recommends fonts-wqy-zenhei`

- 來源：發行版自己的套件，和本機是同一套字型。
- 授權：GPL-2 加字型嵌入例外（看過本機套件的 copyright，裡面另有一段提到 M+ FONTS）。只裝在測試機器上，不進儲存庫，也不發布。
- 成本：安裝後約 16 MB。每個工作多花的時間**沒有量過**，第一次執行時要看；接近上限就拆工作，不提高上限。
- 手機實際用的是別的字型，沒有在這裡比過。
- 建議測試開頭量一個中文字的寬度，不是一整格就失敗，免得字型不見了沒人發現。

## 接著做

1. 併入 origin/main。
2. 在工作目錄開伺服器，跑 browser-outside（`SMOKE_LAYOUT=phone SMOKE_PARTS=views`）。
3. 在 `font/` 放 `node_modules` 連結到 `/opt/node-tools/node_modules`，加上 FONTCONFIG_FILE 跑 `node survey.mjs WORK/g4 none`，再 `python3 -I diff.py`（重寫過，還沒跑過）。
4. `parts.mjs` 現在只剩兩種大小；要全部時，把 SIZES 換成 `survey.mjs` 裡的。
5. 加字型那一步，寫 PR 文字（Refs #25，寫明 `.github/` 的改變）。

## 跑過的檢查

- 修改後：單元測試 1599 項全過；`node --check`、verify-assets 通過。
- 修改前（347458a，有字型）：browser-outside 手機的 views **失敗**（上面那一項），walk 通過；browser-touch 手機全部通過。
- `NOT_RUN` 修改後的所有瀏覽器測試。browser-outside 的 views 跑過一次，420 秒到了還沒跑完；測試用的伺服器在 06:41（UTC）左右被停掉，所以不算。
- `NOT_RUN` depart（跑到一半停掉）、haze、smoke 的手機部分、screens、keep、lean、chatter、hands、time、story；真機。
