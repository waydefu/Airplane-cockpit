---
name: a320-batch
description: 在 Airplane-cockpit 做一批新功能或修正，或把做好的分支接回來。要動程式、分派工作給背景代理、合併 backup 分支、解衝突、跑測試之前使用。
---

# 開始前

- 同時只開少數幾組，做完一組才補一組（使用者要求）。
- 每批自己的分支、自己的檔案。`viewer.mjs`、`app.mjs`、`index.html`、`styles.css`、`environment.mjs` 同一時間只給一組改。
- `app.mjs` 上限 400 行、`viewer.mjs` 500 行，都快滿了：新功能放自己的模組，並登記到 ARCHITECTURE 的模組表；會被 `viewer.mjs` 用到的還要列入 `code.mjs`。
- 交給代理的說明要寫：目標、先讀哪些檔案、不能改什麼、上限（繪製次數、三角形、下載量）、要交回什麼。給規格，不給結論。

# 做

- 分段提交，每段一個目的。先寫會失敗的測試，再修。
- 上限與測試門檻不能為了通過而放寬；不跳過、不停用測試。
- 大型素材改一次就永久留在 git，試做的版本不要提交。

# 接回來

- 舊分支是從較早的歷史長出來的，**不要直接 merge**，會把同樣的改動看成衝突。只取它自己的提交：`git cherry-pick <起點>..<分支>` 或 `git rebase --onto`。起點寫在 HANDOVER 的備份分支表。
- 文件衝突兩邊都留。產生出來的素材不要挑一邊，用 `node scripts/rebuild-models.mjs` 重做，再更新雜湊。
- 沒有文字衝突不代表正確：合完要照使用者的流程走一遍。

# 檢查

    for f in src/*.mjs; do node --check "$f"; done
    node --test tests/*.test.mjs
    bash scripts/verify-assets.sh
    python3 scripts/dev/browser-turn.py node tests/browser-smoke.mjs   # 多組共用一台機器時排隊

- 瀏覽器測試的完整清單在 ARCHITECTURE「測試」。每段控制在一分鐘左右，可以分開同時跑。
- 找沒有參與的人複查，至少一次照引導玩一遍、一次讀程式。修正後重跑受影響的測試。
- 這裡只有軟體繪圖，不能說明手機幀率；聲音只有數字，沒有人聽過就要寫明。

完成後用 `a320-release`。
