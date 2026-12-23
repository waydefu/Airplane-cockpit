# LOOK.md: how the displays, tablets and teaching parts should look (step 1: look and measure, 2026-12-23)
State measured: `lane/t-look` = `takeoff-base` 8c160c3 (contains integrate4 up to 2abe710), no change made yet. Clone: lanes/t-look.
Pictures: look/now/ (own page, 412x915 and 915x412 at 2 device pixels; 12:00, 18:36, 21:00, external power; the ring only in two coarse pictures of another group, "-1730"). Tools: look/tools/. Software rendering: colours count, speed does not.
Colours are read from the finished screenshot, so after tone mapping. S, V = HSV; Y = linear luminance 0..1. [M] measured, [S] stated in a source, [E] my estimate.
For panels, paint and sunlight mat/LOOK.md stays valid; the owner has approved the panel colour: do not touch it.

## 1. What looks programmed today
| # | Finding | Picture | Number |
|---|---|---|---|
| 1 | Display colours are nearly pure and arrive unchanged (`toneMapped:false`) | displays-painted, tablets-displays | [M] green #25e645 S .84; cyan #22d3f5 S .86; amber #ff9a1f S .88 V 1.00; red #ff2f2f S .82 V 1.00; yellow #ffee2e S .82 V 1.00; sky #1b7fd0 S .87; white #f2f4f5 |
| 2 | A display is as bright at midnight as at noon | tablets-displays, columns 3 and 4 | [M] white 245, green #25e645, tablet white 244 at 12:00, 18:36 and 21:00, while the panel falls from #444a55 to #0e0f10 |
| 3 | Glass is missing on the upright screens; only the MCDU, lying flat, shows it by day | displays-painted; MCDU in cockpit-day-dusk-night | [M] black arrives as #070a0d at noon, #05080b at dusk and night: +3 of 255. MCDU #191a1c at noon, #070a0c at night |
| 4 | Fills are one flat colour with a hard edge up to the bezel | PFD, ND, tablet | one `fillRect` each for sky, ground, tapes; no inner shadow, no edge light |
| 5 | PFD and ND lines have one weight; round ends everywhere; frames, scales and letters all equally white | displays-painted | [M] PFD: 67 of 134 strokes are 2.2 wide, `lineCap="round"` for everything. On the photograph (R2) box V .45, arc .84, letters 1.00 |
| 6 | Letters look thin and wiry (**not** too far apart: checked, spacing is right) | displays-painted | [M] same method: spacing ours .85 of the visible height, R2 .83 to .84, there too "1" and "." take a full cell. Stroke ours .13; R2 .22 to .28 with blur, so true value unknown but not thinner |
| 7 | Decimals as large as the whole number | "75.9", "102.2" | R2: .82, .82, .71 of the whole number [M] |
| 8 | System Chinese at weight 600 beside thin technical strokes; amber sentences fill the ND, MCDU | "FMS 地圖未實作", "未實作" x4 | stroke of the Chinese is clearly heavier and taller than the capitals |
| 9 | FCU windows: one pure yellow, no unlit segments, no glass, a blunt black box | cockpit-day-dusk-night, column 3 | [M] #f5b40a S .96 by day; #cf8f07 to #d2a300 at night |
| 10 | Tablet: five equal rows, equal gaps, hard blue tab line, square boxes; same colours day and night | tablets-displays, columns 1 and 2 | [M] green #5fdb79 on all rows; body #0b141b |
| 11 | "帶我去" is a sky-blue plate, the brightest thing in the night picture | guide-night | [M] #82d3fb Y .58 against a picture median of #101214 (Y .006): about 100 to 1 |
| 12 | The ring: 3 px light blue line, equally thick, with dark rims; the second ring in 3D has another blue | guide-upright-1730 | `--act` #8bd8ff; `markers.mjs` 0x62c8ff, [M] arrives #5dbef1 S .61 |
| 13 | Neon: `text-shadow` glow on lamps, readout, dock mark, night names | bar "000", "AC POWER" | 0 0 8px and 0 0 10px in styles.css; [M] landscape: amber readout #ffb143, green #62e08f unchanged from noon to night |
| 14 | Every interface part has the same radius (10), gradient and shadow (`--slab`) | guide-upright-1730 | 11 selectors share one rule |
| 15 | Overhead flow lines and pushed-in prints saturated | overhead, pedestal | [M] lines #249c24 S .77 to #0d960d S .91 by day, #068f03 S .98 at night, there the strongest colour of the overhead; blue triangle of the HDG knob #3f45d2 |
| 16 | Night: some knob bases burn as solid orange rings | tablets-displays, last picture | [M] #cf601c; the lit legend itself is good: [M] #c19760 S .50 |
Landscape (landscape-day-dusk-night): same findings; the "帶我去" plate and the two attitude balls are the first things the eye meets at night.
Good already, keep: warm legend at night, panel paint, bezels, the engraved name in the guide ("MASTER SW"), DEMO line, stroke font.

## 2. What the real thing looks like (facts only; no picture, font or drawing taken)
- **R2** upper ECAM close-up, **R3** flight deck by day, **R8** by night: AAIB report 2/2008 (A319), figures 3, 4, 8. Older CRT units; LCD units keep the same colour meanings. Camera colours are guides, not measurements of the screen: exposure and blur lower S.
  - [M] R2: green #88e295 S .40, cyan #89d0e2 S .39, amber #e2af69 S .54, red #ec5b64 S .61, white #edfaff, black #161a1a.
  - [M] R3 day: sky #2f7aab S .72, ground #5c3219 S .73, black of the ND #191816 beside panel #828587. R8 night: sky #1493be, black #06090d, panel lettering #ac8257 S .49.
  - [M] R2 widths on a 512 grid at half brightness, **blur included** (the picture is only 363 px wide): needle 4.6 to 4.8, dashes 4.3, letters 3.6 to 3.9, arc 3.1 to 3.6, box 3.1 to 3.5. Order and ratio count, not the absolute value. Needle : arc = 1.4; ours on the EWD 4.0 : 2.6 = 1.5, so already right.
  - [M] R2 brightness order: needle #beffc1 V 1.00 lighter than figures #8fdd9a to #a3ebaf V .87 to .95; box frame dark grey #666f77. No photograph sharp enough for PFD or ND line widths.
- Airbus' own printed A320 example (Safety first 26, 2018): amber #f6ae36 S .78, actions in cyan, narrow plain letters.
- FAA AC 25-11B: fixed reference yellow, current value green, selected cyan, earth tan or brown, sky blue or cyan [S 5.8, tables 5-1, 5-2]; pairs of **saturated** red/green, blue/green, yellow/green are to be avoided [S 5.8.7]; colour must not be the only code [S 5.8.1]; dimmable for eyes adapted to the dark [S 3.2.3.1].
- Brightness: about 1000 cd/m2 for daylight and a dimming ratio of 1000 to 1 are typical for cockpit LCDs [S Information Display 2/2009, read as a search summary only]; symbols readable from 1.1 to 86,100 lx, edge of the picture at least half as bright as its middle [S FAA human factors guidance]. No public number found for the A320 unit itself.
- Panel lettering: white 0.5 to 1.5 foot-lamberts (1.7 to 5 cd/m2) at rated voltage [S MIL-P-7788F]: at night letters and displays are of similar, low brightness.
- Tablet: day and night theme is expected of a professional app [S vendor articles]; airline apps are flat, quiet, one accent colour, figures in tabular columns [E]. No confirmed photograph of the A320neo holder measured.
- Hints: one place pointed out, the thing itself never covered, few at a time [S Livefront, Material 1 and Fluent on coach marks]. Quiet way that fits a cockpit [E]: corner brackets or a thin pale line with a dark rim, one short movement, then still.

## 3. Target values
Trial of the colour column on our own painted pictures: look/now/palette-trial.jpg (above today, below new; an earlier, slightly duller version). Contrast on the new background #0c0f11.
| Token (displays-pen-logic.mjs) | Today | New | S | Contrast | Line, letters, glass |
|---|---|---|---|---|---|
| bg / off | #05080b / #030405 | #0c0f11 / #07090a | | | plus glass, below |
| white | #f2f4f5 | #dce0de | .02 | 14.4 | [E] PFD/ND: scale 1.9, long ticks 1.9, short ticks 1.5, separators 1.7; EWD arcs stay 2.6; scales one step darker than letters (#c3c9cb), except the pitch lines on the sky (would be 3.0 to 1): white |
| green | #25e645 | #5ad272 | .57 | 10.0 | letter stroke .145 to .16 [E], try on the phone size first; needles stay 4.0, in a lighter #8fe6a0 |
| cyan | #22d3f5 | #66c6de | .54 | 9.8 | units as the letters |
| amber | #ff9a1f | #e8a03c | .74 | 8.7 | hue 36, away from red and from yellow |
| yellow | #ffee2e | #e8d65a | .61 | 13.0 | fixed references 3.6 with a dark rim of 1 |
| red | #ff2f2f | #e8543f | .73 | 5.3 | flags .17 [E]: red needs the weight |
| magenta | #ff6bea | #d77bdb | .44 | 7.1 | |
| sky / ground | #1b7fd0 / #80461c | #2f74a0 / #74492a | .71 / .64 | white on it 3.8 / 5.8 (today 3.8 / 6.8) | each a gradient of +-6 % in V, darker away from the horizon; horizon line 2.2 |
| grey / dim / dark fill | #4a545e / #7d8a94 / #39434c | #434a51 / #8e979c / #30363b | .17 / .09 | dim 6.5 | value boxes in grey #6a7279, same width as the arcs or a little less |
| line ends | round everywhere | butt; round only inside letters and for needles | | | corners stay round |
| letter advance | 5.9 of 6 units | **stays** (see finding 6) | | | |
| decimals | 1.0 | .82 of the height, same base line | | | N1, N2, limit |
| Chinese on displays | 600, full size | 500, size x .92, `dim` for notes; amber only for the word 未實作; B612 first in the font list for Latin letters | | | words unchanged |
| FCU, clock, battery | #f5b40a / #f3efe0 / green | #e0ab4a S .67 / #d9d5c6 / #5ad272 | | >= 8 | unlit segments at 4 to 5 %; window with inner shadow |

**Glass and light (one place: SCREEN_FRAGMENT in materials-logic.mjs, all displays, small windows and tablets):**
- Black by day at the eye: #0f1214 to #171a1c (Y .006 to .010), at dusk about half, at night the bare background. Real daylight range .003 to .05 (mat/LOOK.md). Raise the base reflection from .012 to about .02, keep a limit (.022 today, at most .03).
- Window picture stays recognisable but weak; grazing view stronger; light from the side takes 10 to 15 % off the picture (viewing angle).
- Edge: 1.2 mm inner shadow under the bezel and a thin lighter line on the lower lip [E]; needs the place on the glass (uv for large displays, a corner attribute for the shared mesh), no texture.
- Night: `c *= 1 - n * .45 * Y(c)`, n = 0 day, .4 dusk, 1 night. White .74 becomes .49, green .49 becomes .38, red .24 only .21; every text colour keeps at least 5 to 1 on black. White stays above red (.49 against .21) but the gap shrinks from 3.1 to 2.3 times. Tablet: also a body one step darker.
- State it in the guide as 顯示亮度隨時間自動調整（示意）; the BRT knobs stay unimplemented.

**Tablet (INK in tablet-kit-logic.mjs):** body #11171b, bar #1b2328, raised #263037, line #2c363d at 1 px, text #e3e7e8, soft #9eabb3, green #7fc497, amber #dcab62, accent #82b4cc. Tab mark: 4 px, as wide as the word, not the whole tab. Rows: line from the label on, not from edge to edge; box radius 5; values in B612 tabular; done rows with quiet label and tick, the first open row stronger. Real app: case edge 6 px darker, glass as above. Touch areas and rows stay where they are.

**Teaching parts and page (tokens at the head of styles.css):**
| Part | Today | New | Contrast |
|---|---|---|---|
| `--act` text | #8bd8ff | #9fd0e8 | 9.9 on #182027 |
| 帶我去 day | #8bd8ff to #74caf5 | #a5cbdc to #8fb9cc, dark text #0f1c25, no blue under-edge | >= 8 |
| 帶我去 night | same as day | #2c3943 plate, text #e8edf0, 1 px edge #9fd0e8 | 10.0 |
| `--green`, `--amber`, `--blue` | #62e08f, #ffb143, #62c8ff | #7fc79a, #e0a850, #86bfda | 10.0, 9.4 on glass |
| ring (guide) | 3 px, full frame, pulses three times | 2 px #cfe6f0 at 90 %, dark rim 1.5 px outside, four rounded corners instead of a full frame; one calm approach of .5 s, then still | shape carries it, not colour |
| ring in 3D (selected) | 0x62c8ff, 1.75 px | same family #bfe0ee, 1.5 px, rim .5; hint rings white at 60 % | |
| operating bar readout | amber with glow | FCU colour #e0ab4a, no glow, inner shadow | >= 8 |
| glow | [M] 8 rules in styles.css | none; the lit name at night keeps at most 0 0 2px at 25 % | |
| radius and shadow | 10 / one | window of glass 4, caps 5, strips 9, sheet 14; shadow only under what floats | |
One meaning per colour stays: pale blue = next step or selectable, amber = caution or not implemented, green = done or normal, white cap = chosen.

## 4. Order of work (effect for effort)
| # | Step | Files | Effort | Cost at run time |
|---|---|---|---|---|
| 1 | Colour table, tablet INK, tokens and night button of the page, no glow | pen-logic, tablet-kit-logic, styles.css, markers.mjs | small, largest effect | 0 |
| 2 | Night factor, more glass, viewing angle, edge shadow | materials-logic.mjs, materials.mjs, viewer-light.mjs | medium, second largest | about 12 shader operations on screens [E], 0 draws, no texture |
| 3 | Line table: 6 named widths, line ends, brightness order (box < scale < letter < needle) | pen-logic; then replace bare numbers in the display modules | medium; many small edits, clashes with groups that work on displays: do last in one go | paint about equal |
| 4 | Letter stroke, decimals, Chinese weight | pen-logic | small; check every page picture | paint + 1 to 2 % [E] |
| 5 | Ring as corners, bar, notices | guide-mark, markers.mjs, styles.css | small | 0 |
| 6 | FCU windows, battery, clock: unlit segments, colour | feedback.mjs, screen-*.mjs | small | digit texture stays; a few triangles more [E] |
| 7 | Tablet rows | tablet-kit-logic.mjs | small | paint + 5 % [E] |
| 8 | Sky and ground gradients | displays-logic, screen-isis-logic | small | 4 gradients made once per canvas |
| 9 | Overhead green, blue print, orange knob rings | FRAGMENT_ALBEDO (print is left out of the grey step on purpose), uCkPanel | medium; look at all panels | 0 |
Before and after for the owner: captain's seat, PFD, tablet, guide strip, each at noon and at night, same crop.

## 5. Limits and checks
- Paint time today, median of 150, software canvas, this machine under load [M]: PFD 3.8 ms, EWD 1.3, SD 1.2, ND 1.0, MCDU .8, tablet .5, ISIS .3. Limit +15 %, measured in the same run as the old code. PFD is the one to watch: no shadowBlur, no filter, no second pass for halos.
- Draws: not counted in this step; the test allows 55 desktop, 45 phone. Nothing above adds one. Download: 0 KB planned.
- No Chinese font of our own: displays need 199 different characters, with the tablet 281; about 30 to 45 KB [E], over the limit.
- Tests compare with `COLORS.red` and so on, so new values pass; literals outside the table must move into it (`#39434c` twice, `#f3efe0`, digits in feedback.mjs, INK).
- Colour-blind check (deuteranopia, OKLab distance): green to amber .055 (today .035), cyan to magenta .060. Small: shape and place must go on carrying the meaning.
- White on sky 3.8 to 1 as today; on the ground of the interface every text keeps 4.5 to 1.
- Seen in passing, not part of the look: numbers of the ND rose are cut at the right edge, "102.2" touches its line, the radio altitude covers the lower pitch numbers. For the displays group.
- Not known: how all this looks on a phone screen outdoors; the owner has to see it. No LCD unit could be measured: the only close photographs that were freely reachable show CRT units. Wikimedia refused by rate limit and Airbus' site by its bot check; both left alone.

## 6. Sources (read 2026-12-23)
AAIB 2/2008: assets.publishing.service.gov.uk/media/5422ee3240f0b613420001ad/2-2008_G-EUOB.pdf . FAA AC 25-11B: faa.gov/documentLibrary/media/Advisory_Circular/AC_25-11B.pdf . MIL-P-7788F: ibiblio.org/apollo/Documents/assist.dla.mil/MIL_P_7788F.pdf . FAA human factors guidance: hfcc.dot.gov, General Guidance chapter 2.1 . Safety first 26: flightsafety.org/wp-content/uploads/2018/07/safety_first_26.pdf . Coach marks: medium.com/livefront/put-me-in-coach-marks-8146c61ca875, m1.material.io/growth-communications/feature-discovery.html (search summaries) . Night mode: bytron.aero, support.foreflight.com (search summaries).
