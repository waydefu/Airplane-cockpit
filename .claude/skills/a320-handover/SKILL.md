---
name: a320-handover
description: 接手或交出 Airplane-cockpit（A320 網頁駕駛艙）的工作。開新對話、使用者說「交接」「換聊天」「先記錄」「現在進度如何」「更新紀錄」「token 用了多少」時使用。
---

# 接手

1. 讀 `docs/HANDOVER.zh-TW.md`，從最上面「接手後…」那一節開始，再讀 `AGENTS.md`。那裡若寫先了解情況，就只回報，等使用者說開始再動手。已決定的事不要再問使用者。
2. 看現況：開著的 PR、`docs/WORKLOG.zh-TW.md` 最後一節、[#25](https://github.com/waydefu/Airplane-cockpit/issues/25)。
3. 要接某一條線，看 HANDOVER 的「備份分支」表，先讀 `backup/notes` 分支裡那一條線的筆記：

       git fetch origin backup/notes && git show FETCH_HEAD:README.md

4. 不能公開的資料在使用者雲端硬碟的私人資料夾「A320 交接資料」。需要時請使用者確認連得到，不要把內容或連結寫進倉庫、工作單或 PR。

# 交出

1. 正在跑的跑完，不開新的。沒推的分支先跑 `python3 scripts/dev/check-public.py origin/main <分支>`，通過才推到 `backup/<名稱>`。
2. 寫得讓沒看過對話的人不用猜：分支、起點、指令、會衝突的檔案、完成條件都寫出來，下一步的指令自己先走一遍。更新三份文件：WORKLOG 加一節（時間、用量、每條線的狀態、真機結果）；HANDOVER 改「進行中」「還沒解決」「等使用者」；LESSONS 補這次踩到的坑。
3. 用量用 `python3 scripts/dev/usage.py` 產生，照表格貼上。不寫模型名稱；註明不等於方案用量，換了機器就只算得到這台的。
4. 別人的照片、使用者的照片、對話全文與非官方手冊的連結只放雲端硬碟。Google Drive 連接器每個檔案上限約 7 MB，圖片要關掉自動轉檔。
5. 告訴使用者：現在能玩什麼、哪些做好還沒上線、下一步、要他決定的事。

回報用繁體中文，先講結果，少用術語。沒做、沒量、沒聽過的要直接說。
