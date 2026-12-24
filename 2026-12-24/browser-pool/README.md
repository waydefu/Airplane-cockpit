# 一次跑多項瀏覽器測試

`backup/notes` 的 `tools/browser-pool` 是早一點的版本，這裡的工作清單比較長。

    bash pool.sh <程式資料夾> <每張畫面至少幾毫秒，平常 0> "<工作名稱的正規式>"
    bash again.sh <程式資料夾> <埠> <記錄資料夾> <同時幾項> < jobs-again.txt

- 清單格式：`名稱|環境變數|測試檔`。`jobs.txt` 全部；`jobs-again.txt` 把大項拆開重跑；`take.txt` 起飛分支用（部分測試只在 `claude/takeoff-joined`）。
- `pool.sh` 的記錄在 `$A320_WORK/pool-<毫秒>/`。`again.sh` 要自己先開網站。
- 四核心時同時跑四項。

這兩支在舊機器上實際用過；換路徑後只檢查了語法。
