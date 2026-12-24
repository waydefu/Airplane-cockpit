# 地面貼圖壓縮品質

比較停機坪貼圖以 KTX2 品質 200／215／235 壓縮後的樣子與大小，顏色先乘 `[1, .95, .81]`。

- `tools/try.mjs 品質 裁切`：壓一張。先在 `tools/` 執行 `npm install`。
- `tools/dec.cjs`、`tools/dect.cjs`：解回圖片；要另外取得 Basis Universal 的轉碼器（three.js 的 `examples/jsm/libs/basis/`）。
- `cmp.py`：並排比較。

輸入是 `scripts/build-surface-detail.mjs` 那一套素材的中間圖。整理後 `NOT_RUN`。
