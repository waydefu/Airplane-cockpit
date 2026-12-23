# Water: rain on the glass, in the air, wiper

Steps 1-6 of `effects/TARGET.md`, in a copy of test page 3. Test page 3 itself, the program and all other folders are unchanged.
Look: `rain.mp4` (45 s, 1280x720), `before-after.jpg`, `rain-test.html` (one file, for the phone).
All pictures were drawn by software on this machine. They show the look, not the speed. **No phone has run this yet.**

## 1. The owner's three sentences

| Owner | Cause in test page 3 | Now |
|---|---|---|
| "Runs diagonally, does not stay; only small drops stay" | big drops (to 15-19 mm) were a fixed picture that never left | beads up to 7 mm at most; 130 real drops gather, let go, run in jerks, mirrored left and right, and leave a thread that breaks into beads |
| "In flight you see rather clearly" | the same lying drops at 140 kt | from 20 to 75 kt they go, biggest first, up and outward; above 75 kt none; only short faint dashes |
| "The wiper does nothing" | behind the blade nearly as much water stayed as elsewhere (measured below) | all water on the glass reads one map; the blade writes "dry" into it in every picture, up to where it is drawn |

## 2. Measured

**Wiper, by day, parked.** Share of glass pixels that the water changes by more than 5 of 255, captain's pane, last build for "new":

| | in the fan, just behind the blade | rest of the pane |
|---|---|---|
| slow, 6 mm/h: old | 29.2 % | 34.2 % |
| slow, 6 mm/h: **new** | **0.2 %** | 16.8 % |
| fast, 40 mm/h: old | 46.3 % | 69.5 % |
| fast, 40 mm/h: **new** | **0.3 %** | 22.8 % |

**Flight, 1,000 ft, 140 kt, 6 mm/h, by day.** Same measure, whole captain's pane: old about 34 %, new under 1 %.

**Runners** (6 mm/h): at the stand about 10 move at once on the captain's pane, usual way 35 deg from straight down (17-54); at 45 kt about 130 deg, so up and outward.

## 3. Cost, counted (1828x822, level 中)

| texture reads, M | old | new | glass alone old | new |
|---|---|---|---|---|
| **rainy night at the stand** | 27.7 | **20.4** | 13.1 | 5.7 |
| stand, storm, wiper fast | 27.7 | 23.6 | 13.0 | 8.9 |
| 1,000 ft, rain | 25.4 | 19.4 | 13.1 | 9.5 |
| 1,000 ft, storm | 25.6 | 20.8 | 13.1 | 10.7 |

- Pixels, M (same order): 3.66 -> 3.66; 4.04 -> **4.29**; 3.62 -> 3.24; 3.63 -> **3.79**. The two higher ones come from renewing the water map in every picture: small target, no reads, but not free.
- Draws: 120 -> 120, 121 -> 122, 102 -> 100, 102 -> 100. Map 1536x716 with two bytes a point.
- Operations of the glass per pixel, by my own rough count (`tools/ops.py`, not Mesa): old 565. New: parked 502, flight 220, flight with melting lamps 299, roll 58-75 kt 643 (dearest, a few seconds), dry 49.
- Look and count did not conflict, so there is one variant only.
- **The 2 ms wanted at the stand are not proven.** The reads there fall by a quarter, but operations only by about a tenth. Not touched: far veil 2.45 M reads, apron 1.87 M, mirror, land. If the phone still shows more than 9 ms, the veil at the stand is next.

## 4. Test page

Home: 看看 / 自動測試. 看看: speed 0-160 kt, rain, wiper off/slow/fast, old / side by side / new, stand / runway / 1,000 ft / approach, day/night, three views; a tap on the picture hides the buttons.
自動測試: three scenes, old and new in turn, 6 s continuous, text to copy; 42 s here, stops by itself at about 48 s. Tried in a browser at 844x390 and 390x844: every button at least 44 px, nothing outside, copy and stop work, nothing loaded from the network, no page or GL error.
In the software browser, storm with wiper was about 3 % **slower** than old; the other two about 3 % faster. That is no phone, but it is the scene to watch.

## 5. What was wrong in each round

1. Trails too few, slant not visible, dashes and wet line invisible.
2. Storm at night good; slant by day still weak.
3. First browser pictures: fan clean, but no trails in moderate rain (each picture wiped out the thread of the one before), far veil too strong through wiped glass, grain beside the pillars in the storm.
4. Trails too dark, like scratches; cleared lanes on the side pane like mud tracks.
5. In flight in moderate rain the dashes could not be seen at all (0.08 % of the glass); parked in moderate rain too little moved.
6. Roll at 45 kt: straight lines across the whole pane, like scratches. Threads now tear within a second there and waver.

## 6. Still not right

- By day the threads are dark on the sky and read a little like drawn lines; in gusts some of them, at the top of the pane, run almost level.
- Two running drops do not join. A drop does not slow down at the rubber edge of the pane.
- Storm in flight (40 mm/h): the dashes are many and similar in length; slight grain beside the left pillar.
- The rain in front of the glass and the wet ground are as in test page 3 except for direction and strength (step 7 not done). The strong orange glow over the airport on the night approach is from test page 3 too.
- Clouds were not part of this work.
- Reduced motion: gusts and dash movement are off in the code; not looked at in a browser.
- The cockpit in the pictures is a stand-in, so reflections of the real one are missing.

## 7. Assumed (示意), nobody measured it

Wiper 1.4 / 0.85 s there and back; dashes 3-8 m/s and how strongly they show; lean at the stand (.62 front, .80 side, +.45 in gusts); growth and pace of running drops; life of a thread (12 s parked, under 1 s at 45 kt); water returns in 50/F seconds; coating .8 front, .5 side; far veil at .55 of its old strength; edges 1.5 px by day, 3 px at night. A pilot could settle the first three.

## 8. Into the real program, in this order

1. `src/water/rain-logic.mjs` -> `src/rain-logic.mjs`, with `tests/rain.test.mjs` (18 tests; `tools/mutate.mjs` breaks the rules in 19 ways, each is caught, every test fails at least once). No three in it.
2. `src/water/shaders.mjs` -> `src/water-shaders.mjs`.
3. `src/water/glass.mjs` -> `src/water-glass.mjs`. **Not** `glass.mjs`: that name is taken by the instrument panes. It speaks plain WebGL 2 through `src/lib/gl.mjs`; the program draws with three, so this file has to be rewritten for three's render targets. This is the main work.
4. It needs: the six pane outlines (`SHEETS`), a small copy of the outside picture for the bending (the program has none; share it with Haze), wind and gusts from `wind-logic.mjs` once that is in, wiper from `wiperSpeed(s, side)` in `exterior-lights-logic.mjs` (knows about power already).
5. `environment.mjs`: old pane shader out, new one in; rain in the air by `rainVector`, veil by `curtain`. As in `src/weather/weather.mjs` here (search `glass2`).
6. New modules into the list in `code.mjs`; the drawn blade in `aircraft-parts.mjs` must use the same `wiperAt`, or the blade and the dry fan drift apart.

Check again: `node tools/build.mjs`; `node --test --test-force-exit tests/*.test.mjs`; `node tools/mutate.mjs`; `node tools/check.mjs`; `node tools/count.mjs out.json old,new 1828x822 stand,main,storm,standwipe`.

## 主工作階段的審查
- 通過：雨刷刷過是乾淨的、飛行中看得清楚、水珠大小、夜間進場。
- **要改**：停著時流下的水痕像玻璃裂痕或刮傷：太細、太長、幾乎水平、顏色太深。要更短、斷成水珠、以往下為主再斜，透明有亮邊，不要深色線。
- 雲和濕地面不在這次範圍。

**手機結果（2026-12-23，兩支）：** 見 `S/phone-results/2026-12-23-rain-haze-reuse.md`。
