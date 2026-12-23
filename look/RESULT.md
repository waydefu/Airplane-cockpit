# RESULT.md: look of displays, tablets and teaching parts (2026-12-23)
Lane: lanes/t-look, branch lane/t-look, base 8c24191 (= takeoff-base). Five commits: d7bac9e screens, 87a9f80 tablets and guide, and three corrections after the judge: ae4c835, f32a475, a8c0638. Nothing pushed.
Pictures for the owner: look/before-after-1.jpg (day), -2.jpg (night, FCU, MCDU, small windows), -3.jpg (tablets, teaching parts, upright). All made on a computer with software rendering, not on a phone.

## 1. What changed
- **Displays:** one table of calm colours and one of seven line widths (displays-pen-logic.mjs). Frames weakest, then scales, letters, needles. Square line ends; round only in letters and needles. Decimals smaller on the engine figures. Yellow marks with a dark rim.
- **Glass and light:** one place (glass-light-logic.mjs, used by materials.mjs): weak window reflection, less light from the side, shadow under the bezel, darker at night. Same for main displays, small windows, tablets, lamps.
- **Small windows:** battery voltage and clock have figures of seven segments, unlit ones just visible. The FCU window has a pane in front.
- **Tablets:** quiet colours by day and by night, finished rows step back, the first open row stands out.
- **Teaching parts:** four thin corners instead of a blue frame, one short movement and then still, 「帶我去」 pale by day and dark with a light edge at night, no glow anywhere, notices are plain panes.
- **Panel print:** green, red and blue print less pure; orange rings around the FCU knobs calmer at night.

No touch area moved. One marking changed on purpose: on the PFD 「氣壓設定」 is now pale grey, only 「未實作」 is amber. The words are the same.

## 2. The judge's points
| Point | Result | Values: before the look work -> (judge, or in between) -> now |
|---|---|---|
| White numbers on the sky | corrected | close: 3.6 -> 3.5 day, 2.7 night -> **4.6 day, 4.0 night** (as measured on the finished picture). From the seat, blurred: 2.2 -> **2.3 day, 2.1 night** (own method, not the judge's numbers) |
| Chinese notes pale | corrected | weight 600 again. MCDU 未實作 7.0 -> 6.7 day, 7.8 -> 5.8 night; PFD 未實作 8.8 -> 7.9 day, 8.9 -> 6.8 night |
| MCDU sentence about the keys grey | corrected, amber and full size again | 7.5 -> 7.2 day, 8.3 -> 6.3 night |
| Green print turns olive at night | corrected | arrow hue 119 -> 92 -> **111**; overhead lines 109 -> 92 -> **112** |
| Pencil turned salmon | corrected | #ce8519 before and now, unchanged |
| Paint time PFD +16 %, standby +18 % | corrected | the cause was the gradient of sky and ground; now eight steps. PFD -2 to +2 %, standby 0 to +8 % |
| Battery and clock look plotted | corrected | seven segments |
| Clock cells lighter at night | corrected | own dark background |
| FCU window flat black | corrected | #040404 -> #141312 day, #010100 -> #090604 night |
| Standby instrument too faint from the seat (found by the browser test, not by the judge) | corrected: the aircraft mark is as heavy as on the PFD | brightest spot, phone 163 -> 144 -> 162; desktop 152 -> 145 -> 153 (the test wants more than 150) |
| Orange rings too strong | corrected | S .86 -> .72, V .80 -> .65 |
| MCDU black too light by day | corrected | #242527 -> #18191b (before the look work #181a1c); limit #171a1c missed by one step |
| Triangle of the HDG knob plain blue | partly | less pure, still clearly blue |
| Ring too pale for the word 藍圈 | corrected | #9fd2ea -> #7cc6ec |
| Tablet dimmed twice at night | eased | the shared dimming takes about a quarter now instead of up to a third |
| Letters are single lines, the point takes a full place | **rejected** | A photograph of a real unit (LOOK.md, finding 6) shows the same: 1 and . take a full place. Letters are 6 % bolder now |
| Corners cut through 「1 BAT 2」 | **not changed** | The place follows the control and the picture; the open sides already show more than the full frame did. Another place needs the position of every label |
| Departure page mostly amber XX, device font for Chinese | **not changed** | XX is the honest state. A Chinese font costs 30 to 45 KB, over the limit |

The judge's numbers and mine come from different methods. Compare only numbers of the same row and method; rows with two values are both mine.

## 3. Main values
white #e4e8e6, green #5ad272, cyan #66c6de, amber #e8a03c, red #ec6250, yellow #e8d65a, sky #2b6a93, ground #70462a, background #0c0f11, figures of FCU #e0ab4a.
Night: light * (1 - .3 * Y / (Y + .15)), half way at dusk. From the side: at most 40 % less. Reflection from the front at most .008 of full light, more only at a flat angle.
Print: red at least (0, .06, .05), green (.07, 0, .14), blue (.09, .14, 0) of the strongest channel.
Contrast in the colour table: every text colour at least 4.5 to 1 on the black of a display, day and night; white on sky at least 3.8, on ground at least 5 (tests).

## 4. Costs
- Draws: 42 in the captain's seat, 40 overhead, the same before and after (upright, 412 x 915). Triangles +2 (glass of the FCU). No new texture or pass.
- Paint time, median, old and new in the same run, software canvas: PFD 1.38 / 1.38 ms, ND .88 / .80, E/WD 1.00 / 1.03, system pages -3 to +3 %, MCDU .70 / .70, standby .30 / .33 (+8 %), tablet .28 / .30, clock .050 / .075 (the timer steps in .025). Limit was +15 %.
- Download: +8.2 KB compressed for the changed files of src and styles.css.
- Shader: a few more operations per pixel on panels and glass. The effect on a phone is not known.

## 5. Checks
- node --check clean, 800 unit tests pass, verify-assets passes.
- Browser, passed: touch slide, scroll, range, zoom, fit, stack, strip, end; hands on the phone (bar, ring, still); screens faults (desktop and phone); smoke (fallback, desktop, scenery, mobile, landscape); controls on the phone, all 70 (panel) and all 73 places (cockpit), in three shares.
- After the last commit only screens faults and smoke (mobile, landscape, desktop) were repeated. That commit changes three lines of the standby instrument.
- Browser, failed, **and failing in the same way on the unchanged base**: touch waiting, cockpit, side, hand, handSide; screens windows (right tablet at 851 x 393). Not touched. Someone has to decide whether tests or page are out of date.
- Not run: controls on the desktop and in landscape, story, keep, lean, chatter, outside, network parts.
- No limit of an existing test was lowered. Two older tests were adapted: the needle of the PFD is found by its colour and no longer by width 3.5, and the FCU test allows the added blank to equal the empty figure. New tests: glow, contrast of the tablet by day and night, night dimming, print colours, segments. The limit for red print at night (purity below .9) is my own, set after seeing the value .87.
- The desktop brightness test of the standby instrument passes by only 3 of 255; the old look passed by 2.

## 6. Not done, not known
- Brightness, reflections, reading outdoors and frame rate on a real phone.
- The BRT and DIM knobs are not built; the brightness follows the time of the scene. The manual says so.
- The shape of the battery and clock figures was not compared with a photograph of the real units.
- With no AC power the FCU window has no pane, only the black of the model.
- The pictures in the manual and README still show the old look; take them again after the merge.
- Seen, not from this work: numbers of the ND rose and of the vertical speed cut at the right edge, the yellow speed line runs through a number, the radio altitude covers pitch numbers. For the displays group.

## 7. Moving it onto the merged main
Do **not** merge the branch: the histories differ and many files would conflict that have nothing to do with the look. Apply only the five commits, after takeoff-base, t-page and t-view are in:
`git fetch <t-look> lane/t-look && git cherry-pick 8c24191..FETCH_HEAD` (only tried as one three-way merge with git merge-tree, nothing saved; picked one by one, the same place may come up twice).

| Target | Conflicts |
|---|---|
| takeoff-base 8c24191 | none |
| t-page 16c368a | styles.css, 6 places |
| t-view aeffcae | styles.css, 2 places (both also among those of t-page) |
| takeoff-b 183f4b5 | styles.css 14, markers.mjs 1, style.test.mjs 1, ARCHITECTURE 2, MANUAL 1: older page, so take the page of t-page first |
| takeoff-c 09e9c20 | styles.css, the same 6 places as t-page. The lane was still being worked on (files staged, not committed), so try again when it is finished |
| integrate4 alone | 10 files (displays-logic 8 places): the displays commits of takeoff-b are missing there. Do not put the look on it before those |

How to solve styles.css (t-page, t-view, takeoff-c):
1. Tokens at the head: keep `--time` of t-page **and** `--r-glass`, `--r-sheet` and the new radii of the look.
2. Floating parts: keep the look's three rules and add `.time` to the first one (same box as `.coach`).
3. Main button: the look's rule, with `.is-wanted #timeWait` added to the selector; `--act-hi` to `--act-deep`, edge `--act-edge`, no blue under-edge.
4. `.loading`: the height of t-page (with `--time`), the background of the look.
5. Layout beside the notes: the rules of t-page, t-view or takeoff-c; add only the look's line `.grip-keys output{font-size:18px;padding:0 6px}`.
6. `.gate-hero` and `.gate .lead`: the weaker green light of the look, `max-width:min(27em,100% - 250px)` of the others.
Then run tests/style.test.mjs; it finds glow and missing tokens. New displays code: take colours only from COLORS and widths from LINES, no hex values, no round ends set by hand.
