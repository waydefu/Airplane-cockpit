# 標籤計畫（Airplane-cockpit，2026-12-23 讀到 29 張開啟中的 issue）

只加不改、不刪。用技能的 `governance-core.mjs` 比對：新增 1 個（`status:needs-decision`）、沿用 2 個（`bug`、`enhancement`）、其餘 8 個預設標籤不動。

| issue | 現有 | 要加 | 理由 |
| --- | --- | --- | --- |
| 32、33、34、35、36、37、38、39、40、41 | 無 | `enhancement` | 和其他 issue 一致 |
| 22 | enhancement | `status:needs-decision` | 等維護者用手機跑縮圖測試頁（依 HANDOVER） |
| 28 | enhancement | `status:needs-decision` | 研究完成，等維護者說開始 |
| 8、11、12、13、14、15、16、17、18、19、20、21、23、24、25、26、27 | enhancement | 不加 | — |

## 「等別的工作」用 GitHub 原生關係，不用標籤

右側 Relationships → Mark as blocked by。畫面會顯示 Blocked，不必多維護一個標籤。目前沒有任何關係。

| issue | 等 | 依據 |
| --- | --- | --- |
| 12 | 11 | 內文 |
| 13 | 8、11 | 內文（小螢幕 #10 已完成） |
| 17 | 16 | 內文 |
| 19 | 14、18 | 內文 |
| 21 | 20 | 內文 |
| 26 | 17 | 內文 |
| 32 | 8 | 內文（#9 已完成） |
| 39、40 | 13 | 內文 |

## 內文過期，協調者決定要不要改

- 34 寫「等 #9 合併後開工」，11、15、27 寫依賴機外與地勤那批（#7）：都已合併。
- 14 寫畫面依賴 #13，但拖車與起飛已經在做：改依賴，或說明只先做零件。所以沒有列入上表。
- 18 的兩個待辦都已完成：七個縣市的高程檔都已收到（在 airplane-cockpit-sources，待推送），專案也已另開。所以不加等待標籤。它寫的「依賴牽引與起飛的手機效能試驗」沒有對應的 issue，沒有列入上表。
- 23 等「進行中的幾條線合併」，沒有對應的 issue，無法設關係。

## 執行（維護者同意後；沒有執行過）

```sh
R=repos/waydefu/Airplane-cockpit
gh api -X POST $R/labels -f name='status:needs-decision' -f color=0e8a63 -f description='等維護者決定、實機測試或提供資料'
for n in 32 33 34 35 36 37 38 39 40 41; do gh api -X POST $R/issues/$n/labels -f 'labels[]=enhancement'; done
for n in 22 28; do gh api -X POST $R/issues/$n/labels -f 'labels[]=status:needs-decision'; done
# 「被誰擋住」：前面是被擋住的 issue，後面是要等的 issue
while read -r n b; do
  gh api -X POST $R/issues/$n/dependencies/blocked_by -F issue_id="$(gh api $R/issues/$b --jq .id)" </dev/null
done <<'LIST'
12 11
13 8
13 11
17 16
19 14
19 18
21 20
26 17
32 8
39 13
40 13
LIST
```
