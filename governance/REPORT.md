# 倉庫治理：結果（2026-12-23）

依 `repository-governance-bootstrap` 與它指到的文件做。沒有推送、沒有寫入 GitHub、沒有改設定。

## 1. airplane-cockpit-sources：Lite

理由：只有原始資料，不執行、不發布，一位維護者。資料一旦被網站引用就不能消失，所以在 Lite 之外多加一條主分支規則。

- 檔案在 `sources/`：AGENTS、SECURITY、issue 選單與一張表單、`check.yml`、設定清單。內容規則只寫在他們的 README，AGENTS 指過去，不寫第二份。
- 檢查只有一個，用整理資料那組的 `verify.sh`，工作名稱 `verify`。我的 `check.yml` 和他們的相同，只多了固定 Action 與系統版本，直接取代。
- **一定要一起套用 `sources-verify.diff`**：`verify.sh` 現在不准其他檔案存在，放進治理檔會失敗（已重現）。
- 在他們的 fd08131 副本上測過：4 個資料夾、344 MB 通過；改動、多檔、少檔、放錯位置、缺授權全文都會失敗。之後若有新內容，要再跑一次。
- 他們的 README「規則」請加一行：「檔案或授權有問題請開 issue；個人資料、金鑰或惡意檔案請照 [SECURITY.md](SECURITY.md) 私下回報。」

## 2. Airplane-cockpit：Standard

理由：長期、多代理，但只是靜態網站，沒有帳號、伺服器與金鑰。Advanced 要的交接、模組圖、獨立複查已經有了；再加 ADR 資料夾等只會多出要維護的檔案。

- 目前真正有強制力的：沒有。main 沒有任何規則；CI 會跑，但沒過也能合併。
- 只寫在文件裡的：不直接改 main、維護者同意才合併、獨立複查。
- `main/` 直接蓋上去（會取代 AGENTS.md），`main-patches/` 用 `git apply --3way`：
  - `AGENTS.md`：模組清單改成指向 ARCHITECTURE 的模組表（測試保證表完整），其他規則保留。
  - `01-docs.diff`：README 加一行回報方式；HANDOVER 刪掉三行已解決的事。
  - `02-workflows.diff`：Action 固定到最近成功執行所用的 commit；新增 `browser-gate`；**刪除已用完、唯一能改倉庫內容的匯入流程**。
  - `tests/workflows.test.mjs`：守住固定、唯讀、`browser-gate` 等齊所有工作。
- 驗證（本機）：main 加上全部修改，480 項測試通過；合到手機介面整合分支（2abe710，不含未提交的改動），621 項通過。機外整合分支（e270ae7）只在 browser-smoke.yml 有衝突，未處理；解的時候照 `browser-gate` 的測試補齊。表單、Dependabot 與流程檔用 schema 和 actionlint 檢查過；故意弄壞六種流程設定，測試都會失敗。
- NOT_RUN：GitHub 上的 `browser-gate`、表單顯示、規則匯入、瀏覽器測試。
- 標籤見 `LABEL-PLAN.md`，缺口見 `GAPS.md`。

## 3. 和技能不同的地方

| 技能 | 這裡 | 原因 |
| --- | --- | --- |
| `type:*`、`priority:*` 標籤 | 用現有 `bug`、`enhancement`；不設優先級 | 已有慣例；順序只看 #25 |
| `status:blocked` | 用 GitHub 的 Blocked by 關係 | 不用多維護一個標籤 |
| 只准 squash | 只准 merge commit | 現在的做法 |
| 單一 `final-gate` | `validate` 加 `browser-gate` | 分在兩個流程，不能互相等待 |
| docs/INDEX、CONTRIBUTING、漏洞表單範本 | 不放 | AGENTS 已有索引；沒有外部貢獻者；GitHub 內建表單夠用 |
| Lite 不含分支規則 | 加上 | GPL 原始資料的連結不能失效 |
| Lite 含標籤字典 | sources 不放 | 只用 GitHub 內建的 `bug`，沒有東西要管 |
| 根目錄放 LICENSE | sources 放在 `LICENSES/` | 每個資料夾授權不同，README 有對照表 |
| Dependabot alerts | 不開 | Action 固定到 commit 後不會產生警示 |

## 4. 步驟

1. sources：資料定稿 → 蓋上 `sources/` 與 `sources-verify.diff` → 跑 `verify.sh` → 首次推送 → 維護者做設定。
2. 主倉庫：下一個 PR 帶 `main/` 與 `main-patches/`，兩個檢查都過後由維護者合併。
3. 標籤與關係：維護者同意後由代理執行。
4. 第 2 步合併後才匯入主分支規則，再用一個故意失敗的 PR 確認擋得住。

和搬移計畫（sources/MOVE.md）對過：

- 它要在 sources 的版本加 tag。`main` 受保護後，commit 就不會消失，不需要 tag；真的要加，就另建 tag 規則（New tag ruleset，勾 Restrict updates、Restrict deletions），否則 tag 仍可被改。
- 它要在 `ci.yml` 加 `actions/setup-node@v4`：要改用 `browser-smoke.yml` 裡已固定的那一行，否則 `workflows.test.mjs` 會失敗。
- 它也要刪除匯入流程，和這裡一致。

## 5. 維護者的設定清單

兩個倉庫都要做；完整說明在各自的 GITHUB-SETUP。

| 設定 | 點哪裡 | 保護什麼 |
| --- | --- | --- |
| 私下漏洞回報（兩邊都讀到未開） | Settings → Security and quality → Advanced Security → Private vulnerability reporting → Enable | 漏洞不會被貼在公開 issue |
| 金鑰掃描與推送攔截 | 同一頁 → Secret Protection、Push protection → Enable | 金鑰在推送時擋下 |
| Actions 唯讀 | Settings → Actions → General → Workflow permissions | 自動檢查不能改倉庫 |
| 外人 PR 先批准（主倉庫） | 同一頁 → Approval for running fork pull request workflows → Require approval for all external contributors | 陌生人不能任意使用自動檢查 |
| 主分支規則：主倉庫 | Settings → Code, planning, and automation → Rulesets → Rulesets → New ruleset 的下拉選單 → Import a ruleset → `governance/ruleset-main.json` | 不能刪除、改寫，沒過檢查不能合併 |
| 主分支規則：sources | 同一頁 → New branch ruleset，照清單勾，檢查選 `verify` | 原始資料連結不失效 |

## 6. 會妨礙現在做法的設定

- **不要開**：Require linear history、只准 squash、核准人數 1 以上、Require signed commits、規則套用所有分支、合併後自動刪分支、auto-merge、強制 Action 固定雜湊（發布可能失敗）。原因寫在 GITHUB-SETUP。
- **會多花時間**：PR 必須含最新 main；兩個 PR 同時開時，後一個要更新並再等約 10 分鐘。
- 草稿 PR、工作分支、`backup/` 分支都不受影響。
- 規則擋不住一件事：代理用維護者的帳號，GitHub 分不出是誰按合併。

## 7. 要維護者決定

1. 同意刪除匯入流程嗎？建議同意；不同意就要改測試。
2. 可否刪除已完全併入 main 的舊分支 `backup/radio`、`feature/a320-open-source-cockpit-zh-manual`？其他 `backup/` 還有不在 main 的 commit，先留著。
