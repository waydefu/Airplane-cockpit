# 雲圖的小工具

正式的做法在 `main` 的 `scripts/sky/`，這裡只有挑選時用的：

- `src/seeds.py 雲名 種子…`：試不同種子，量最大的一片空白。
- `src/cov.py`、`src/few.py`、`src/cmp.py`、`src/tc.py`：量遮蔽率、比較不同參數的圖。
- `src/recipes.py`：少雲（few）的另一組試驗參數，**沒有採用**。

要和 `scripts/sky/` 的檔案放在一起，並先跑過 `scripts/sky/build.sh`（四核心約兩小時，結果在 `A320_CACHE`）。整理後 `NOT_RUN`。
