# 缺口（Airplane-cockpit，main a8da27f）

| 缺口 | 風險 | 處理 |
| --- | --- | --- |
| main 沒有任何規則（rulesets 為空，分支 protected=false） | 誤推、強制推送、沒過檢查就合併 | ruleset-main.json |
| 瀏覽器檢查有 18 個名稱，跟著測試清單改變 | 拿來當必要檢查，改測試就全部卡住 | 新增固定名稱 browser-gate |
| Action 用版本標籤，沒有固定 | 標籤被改指向就會執行別的程式 | 固定到最近一次成功執行所用的 commit |
| import-a320-assets.yml：唯一能改倉庫內容的流程，2026-11 已用完；NOTICE 雜湊是舊的 | 再跑一次會在該分支放回舊 NOTICE | 刪除（要維護者同意） |
| 沒有 SECURITY、issue 表單、PR 範本、標籤字典；私下回報未開 | 沒有安全的回報管道 | 已備檔案；設定由維護者開 |
| AGENTS 的模組清單過時，和 ARCHITECTURE 重複 | 規則互相矛盾 | 改成指向模組表；測試已保證表是完整的 |
| 複查只寫在 PR 內文（#29、#42、#43），沒有 review 紀錄 | 事後查不到誰看過什麼 | PR 範本固定一欄 |
| 瀏覽器測試只在 PR 跑，main 不跑 | 兩個 PR 接連合併時，合起來的結果沒測過 | 規則要求 PR 包含最新 main |

不處理，只記錄：

- `ubuntu-latest` 目前是 26.04，會自己升級。
- 6 個 Action 有 Node 20 停用警告；固定後由每月一個 Dependabot PR 更新。固定不涵蓋 Action 內部再用的 Action；GitHub 現在建議的 `actions.lock` 鎖定檔可以，但要多裝一個 `gh` 擴充工具，先不採用。
- Dependabot alerts 不開：固定到 commit 的 Action 不會產生警示，也沒有其他套件清單。three.js 走 CDN，要自己留意新版。
- 沒有 CodeQL。可在 Settings → Advanced Security 開預設設定；先觀察，不列為必要檢查。
- 沒有 CONTRIBUTING、行為準則、ADR 資料夾、發行標籤：目前沒有外部貢獻者，決定記在 HANDOVER。
- 退回方式是還原合併後重新發布，沒有演練過。
- 代理權杖讀分支保護時被 GitHub 拒絕（403），判斷沒有管理權；沒有試過寫入。Actions 權限被這個環境的代理伺服器擋下，密碼掃描的現況也讀不到。
