# GitHub 設定

檔案放進倉庫不會自動打開設定。由維護者照順序做，回到同一頁確認後才填日期。

| 順序 | 設定 | 在哪裡 | 保護什麼 | 確認日期 |
| --- | --- | --- | --- | --- |
| 1 | 私下漏洞回報 | Settings → Security and quality → Advanced Security → Private vulnerability reporting → Enable | 沒開之前，SECURITY.md 的連結不能用 | 2026-12-24 已開 |
| 2 | 密碼掃描、推送攔截 | 同一頁 → Secret Protection、Push protection → Enable | 金鑰在推送時就被擋下 | 未確認 |
| 3 | Actions 唯讀 | Settings → Actions → General → Workflow permissions → 選唯讀的那一項；不勾「Allow GitHub Actions to create and approve pull requests」 → Save | 沒寫明權限的自動檢查不能改倉庫 | 未確認 |
| 4 | 外人的 PR 先批准才跑 | 同一頁 → Approval for running fork pull request workflows from contributors → Require approval for all external contributors → Save | 陌生人不能任意使用自動檢查 | 未確認 |
| 5 | 標籤 | Issues → Labels → New label：`status:needs-decision`，顏色與說明照 [labels.json](../governance/labels.json) | 一眼看到等維護者的事 | 2026-12-24 已建 |
| 6 | 主分支規則 | 見下 | main 不會被刪除、改寫，沒過檢查不能合併 | 未生效（2026-12-24 查過） |

## 主分支規則

等 `validate` 和 `browser-gate` 在同一個 PR 都成功一次、那個 PR 也合併之後才做。太早做，`browser-gate` 還不存在，所有 PR 都會卡住。

Settings → Code, planning, and automation → Rulesets → Rulesets → New ruleset 的下拉選單 → Import a ruleset → 選 [ruleset-main.json](../governance/ruleset-main.json) → 看過內容 → Create。

效果：

- 必須走 PR，核准人數 0。不能核准自己的 PR，設成 1 就永遠合併不了。
- `validate` 與 `browser-gate` 都要成功，而且 PR 要包含最新的 main；落後時按 Update branch，再等一次檢查（約 10 分鐘）。
- 對話要解決；只能用 merge commit 合併；main 禁止強制推送和刪除。
- 只管 main。工作分支和 `backup/` 分支不受影響，草稿 PR 也照常。

套用後，用一個故意失敗的 PR 確認真的合併不了，再關掉它。要退回，到同一頁刪掉這條規則。

## 不要打開

| 設定 | 原因 |
| --- | --- |
| Require linear history、只准 squash | 我們用 merge commit 保留每一批的紀錄 |
| Require approvals 1 以上、Code Owners | 只有一位維護者，會把自己鎖住 |
| Require signed commits | 只要有一筆 commit 沒簽章，整個 PR 就合併不了；目前的 commit 並非每筆都有簽章 |
| 規則套用到所有分支 | 會擋住工作分支和 `backup/` 分支 |
| Automatically delete head branches | 工作分支會重複使用，合併後不能刪 |
| Allow auto-merge | 合併要由維護者決定 |
| Require actions to be pinned to a full-length commit SHA | 發布用的 `upload-pages-artifact` 內部還用版本標籤，可能讓發布失敗 |

Dependabot alerts 開了也沒有作用：固定到 commit 的 Action 不會產生警示，這裡也沒有其他套件清單。更新靠 `dependabot.yml` 每月開一個 PR。

## 仍然擋不住的事

- 代理用維護者的帳號推送。GitHub 分不出是誰按合併，所以「維護者同意才合併」只是約定。
- PR 可以連檢查一起改掉；動到 `.github/`、`scripts/verify-assets.sh` 或測試的 PR 要親自看。
- 發布流程在合併後才執行。更新 Action 的 PR 合併後，要看 Pages 有沒有發布成功。
- 自動檢查用軟體繪圖，不能代表手機幀率。
