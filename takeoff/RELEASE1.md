# Release 1 of the take-off: time

What the pull request says and shows. Clone `WORK/lanes/takeoff-c`, branch **`lane/release1`** (9c358f2): integrate4 fbb9622, the ten commits of the take-off base, and one commit for this release. Not pushed. `lanes/t-page` is the older state before the review.

## Title

讓時間走快一點：等待有倒數，可以等到完成

## Text of the pull request (zh-TW)

校準慣性系統要 5 分 31 秒，APU 啟動約 1 分鐘。以前只能等。現在：

- 開始等的時候，引導列上緣自己出現一列：什麼正在進行、還要多久。沒有東西要等時不出現。
- 「等到完成」：最快 ×16，那件事一完成就自動回到原來的快慢。也可以自己選 ×1、×2、×4、×8、×16。
- 等的事停在需要你的地方時，會寫出缺什麼，例如「貨艙門沒有電力，請先接通交流電」。
- 不能那麼快時，畫面寫出原因：引擎啟動中、無線電通話中（×1）、從機外看著車輛開動（最快 ×4）。
- 選取了控制器或隱藏介面時，只要時間不是照常速，倍率鍵仍留在畫面上。
- 新的警告會讓時間立刻回到 ×1，並先說是什麼警告；按座艙開關或離開網頁會停止等待。
- 語音永遠是正常速度；APU 的聲音跟著時間；時間加快時隨機對話不會自己開始。
- 引導把校準當成可以同時進行的事，最後會說慣性系統還要多久。
- 接著上次、重設、重新開啟都從 ×1 開始。校準時螢幕不會自己關。

還沒有的：飛機不會移動，沒有「開始後推」。平板「離場」頁寫明「後推與滑行未實作」，數字是計畫值，不是性能計算。

## What to show

New pictures in `WORK/takeoff/release1-shots/`, all with the 3D cockpit, made with software rendering, just before the last rebase; the program of this release has not changed since. They are only for the pull request and are not in the repository. Those in `lanes/tmp-page/shots/` are older and mostly show the loading screen: do not use them.

| Picture | Shows |
| --- | --- |
| `up-line.png` | upright phone, just after the three knobs were turned: the line has come by itself |
| `up-speeds.png` | the choice of speeds |
| `up-selected.png` | a control is selected while time runs at ×8 |
| `up-limited.png` | time held back while somebody speaks, with the reason |
| `side-line.png`, `side-limited.png` | the same on its side |
| `small-line.png`, `small-panel.png`, `small-speeds.png`, `small-selected.png` | the smallest phone, 360x640 |

## What to try on a phone

1. 從冷艙開始, follow the guide to the three IR knobs. The line appears by itself, about 5:30.
2. Go on with the APU while it counts. Press 「等到完成」 there: the APU is ready after about 4 seconds, its sound runs up with it.
3. Press 「×1」, choose ×8, then play a tower example: ×1, with the reason; afterwards ×8 again.
4. Tap 「×1」 twice quickly: the choice opens and nothing is chosen.
5. Open the choice of speeds and use the back gesture: only the choice closes.
6. Close the page in the middle of the alignment and open it again: 「接著上次」 goes on at the same time, at ×1. While the cockpit loads, time stands still and the line says so; 「等到完成」 lets it go on at once.
7. Only BAT 1 on, call 前貨艙裝載, 「等到完成」: the page says that the cargo door has no power.

## Decisions that differ from the plan

- The speed button is on the strip of the guide, not in the status row at the top. That row is full on an upright phone and out of reach of the thumb. The countdown stands in both.
- From outside, time is limited to ×4 while vehicles drive. Fading vehicles at ×8 and ×16 is not made.
- With a chosen speed the line comes only for what lasts longer than 1.5 s, so that a door does not make it flash.

## Not in this release

- Everything that moves the aircraft. A save that says the aircraft is under way comes back to the stand.
- Real times of the ground services and of the self tests.

## Joining with the other lanes

- The sound lane is in already: the APU schedule of that lane is divided by the speed of time, and planned again when it changes (`src/audio.mjs`). The starter motor is now silent while the intake flap opens, because the real start of the APU has that phase.
- The displays say 155, as the windows do. One constant, `PARKED_TURN` in `src/scene-frame-logic.mjs`; P7b removes it when the scene is turned to stand 88.
- What comes next is in WAVE-C.md.

## Checks

On the tip of `lane/release1`:

- `node --check` on all modules; 840 unit tests pass, none skipped; asset hashes. Each of the ten base commits also passes its own unit tests.
- Browser, software rendering, all passed: `browser-time` line and limits; story with ×16 on a computer and on its side (5:31 takes 21 to 23 s); first steps in real time, upright; every control upright; touch slide, scroll, strip; hands taps upright and around, bar, ring on its side; keep save, back, screen on a computer; broken windows and tablet; smoke scenery and 16 network cases.
- Just before the last rebase (which brought documents and one fix in `src/panel-slide.mjs`), also passed: `browser-time` voices, wait, leave; story with ×16, the whole guide and the usual mistakes, upright; keep, all parts, upright; touch, all parts; sound; outside, chatter, instrument windows, hands and lean, upright; smoke fallback, desktop, mobile, landscape.
- The first run of `browser-sound` failed because my own file server gave a text file the wrong type; the second passed.
- Work: 16 steps per quarter of a second at ×16, 1 at ×1 (1.9 against 0.3 ms, measured before the review).
- Not run: controls on a computer and on its side; chatter, outside, screens and lean on a computer; and everything on a real phone. Nobody has listened to the sounds. The workflow of GitHub has not run.
