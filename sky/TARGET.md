**NEW and BINDING, 09:40 UTC, words of the owner: 「要分多雲少雲，雲的形狀與高度都有資料可查」. Read sky/CLOUDS.md first: five amounts in eighths, kinds after WMO, heights from five years of reports of Songshan, presets with several layers, and the six tests. Check and correction must go through it line by line.**

**Notes of the main session on the first compare.jpg (09:17), for the check and the correction:** a big step forward. To look at: (1) 18:00: green tint on the ground and at the horizon below the sun, and the glow burns out far too wide compared with o22/o23; (2) 18:45: every piece equally red over the whole sky with bright blue between: compare o20, o30, o31, where only the undersides near the sun side burn, the rest is violet-grey and the blue is darker; also the ground stays unlit under a burning sky; (3) cloudy afternoon: much too dark and flat for an afternoon, no structure in the base, compare o13, and the airport looks like dusk; (4) noon: fine, but the blue is pale, compare a11; (5) from above and between layers is not shown yet.

**NEW, 09:35 UTC: eleven views from the AIRCRAFT, sky/ref/air/sheet.jpg and LIST.md (belong to others: facts only). The sky must also hold from above and between the layers: judge a03, a04, a10 and a11 too, from about 3,000 m and 10,000 m. If the chosen method (pictures calculated beforehand from the ground) can not do that, write it plainly in RESULT.md with what is needed; do not hide it.**

**NEW, 2026-12-23 about 09:20 UTC: the owner sent thirty-one more pictures, taken by the owner: sky/ref/owner/sheet.jpg and sheet2.jpg, o01 to o31, meaning of each in sky/ref/owner/LIST.md. They extend the minimum. Judge at least against o01/o03 (altocumulus with dark layer below), o05 (three layers), o21 (ordinary day), o22-o25 (same clouds, changing light), o28 (whole circle of colours), o31 (lit from below), o08 (from a height after sunset), o12 (violet dusk), o13 (closed sky) and o20 (burning sunset), side by side. Private: never as a texture, never in a repository.**

**Phone result on the BASELINE phone, 2026-12-23 (Adreno 740; replaces the note below): a smaller cloud picture does save 1.6 ms (1828x822) to 2.6 ms (2285x1027), but the clearer one (0.7 instead of the smallest) costs about 0 on both phones: use the clearer. Outside at 3/4 side saves 3 to 4.3 ms. New middle level in rain at 1,000 ft: 9.0 ms, in cloud without cockpit 4.7 ms. (alive/world/phone/adreno-740-test3.txt)**

**Phone result, 2026-12-23 (Adreno 840 only, not the baseline): drawing the outside at 3/4 side saves 1.4 to 1.9 ms; making the cloud picture smaller saves about 0 to 0.3 ms, a clearer cloud picture (0.7) costs about 0.** So do not blur clouds to save time unless the Adreno 740 shows otherwise (alive/world/phone/adreno-840-test3.txt).

**Owner, 2026-12-23 about 09:00 UTC, on the clouds of world test page 3 (alive/world/lighter.jpg): "the clouds do not pass either, they are far too different from the reference pictures."** Neither the old nor the softened clouds of that page count as a base; the seven pictures are the minimum, also at reduced cloud resolution (crisp edges, fine structure).

# The sky: what must be reached, and how it is judged

The owner's seven pictures (`ref/`) are the minimum. They are for looking and measuring only; `score/regions.json` belongs to them and stays out of the repository too. (m) measured with `score/`; (c) calculated from physics, `score/light.py`, `score/sun.mjs`; (e) by eye; (g) guess. No phone speed is claimed anywhere here.
## 1. What the pictures have, and what ours lacks
Compared at one common sharpness: day 10, evening 6.5 pixels per degree. Lens angles of the photos are (g); 20 % more or less changes no verdict. "Ours" = seven test pictures from `alive/world`.

| | their sky | our sky now | goal |
|---|---|---|---|
| Cover, day (m) | 1: 85 %, 2: 92 % (thin veil counts as cloud; blue shows at 12-22 deg, not near the horizon) | 18, 59, 74 % | 76-93 % |
| Size of the holes, day (m) | small to large: 0.3 / 0.7 / 3 deg (10, 50, 90 %) | largest 7 to 28 deg | many small, few up to 6 deg |
| Spread of sizes (m) | about 6 octaves in play; small forms .024-.050, about as strong as the large | small forms .010-.044, large ones 1.6 to 7 times stronger | 5.6 octaves or more; fine forms inside the cloud, not only at its rim |
| Edges, day (m) | middle width .33-.46 deg, sharp and soft side by side (90 % : 10 % = 3.3-3.6) | .48-1.03 deg; on single balls only 2.1 | under .48 deg, mix over 3.2 |
| Sunlit rim : belly, day (m) | 1.3-2.1; belly is neutral grey (chroma .008-.014) | 1.8-2.9; belly up to .024, the blue of the sky | 1.2-2.3, belly under .017 |
| Horizon to zenith, day (m) | holes keep their lightness (.48-.58); colour deepens .05 to .09 up to 15 deg; white band below 5 deg | similar in clear weather (.05-.084) | keep, bluest hole .05-.10 |
| Evening colours, lit parts (m) | hues spread over 61-81 deg: yellow at the horizon, orange, red, pink above; chroma .10-.16 | one salmon tone: 10-15 deg, chroma .05-.07 | 57 deg or more, chroma .095-.15 |
| Lit share, evening (m) | 43-73 % | 2-32 % | 42-75 % |
| Perspective (m): how much wider than high forms are at 1-4 / 4-8 / 8-14 / over 22 deg | all seven: 2.9-5.2 / 1.8-5.4 / 1.6-3.0 / 1.1-1.7 | .9-2.5 at 4-8 deg, .7-1.4 above 22: towers, not a sheet | at least 2.9 / 1.75 / 1.6 / about 1 |

**Where the eye sees at once that ours is computed**, worst first (e, numbers above): (1) separate balls in an empty sky, no connected field; (2) no rows closing into flat bands at the horizon: clouds stand like walls and have the same shape at every height; (3) dusk has one colour everywhere, whatever the direction and distance from the sun; (4) shaded clouds have the blue of the sky, so they look like holes; (5) the rim has one softness all round, with small steps; it looks cut out although it measures softer than the photos; (6) smooth inside, no small torn pieces around large ones, no thin veil; (7) near clouds are blurred by small working pictures.
## 2. Colours a real evening gives (c), white cloud at 3 km, camera set for daylight, 15 % light from the sky
| true sun elevation | +5 | +2 | +1 | 0 | -0.5 | -1 | below about -1.5 |
|---|---|---|---|---|---|---|---|
| lit cloud, sRGB at equal lightness | 165 158 136 | 182 154 109 | 195 148 93 | 219 135 75 | 237 121 67 | 255 93 63 | no direct light; higher clouds follow later |
| chroma / hue | .03 / 94 | .07 / 79 | .09 / 70 | .13 / 55 | .16 / 44 | .21 / 32 | grey-violet, quickly |

- So fire is real, but red comes late and dim (direct light at 0 deg is 2 % of high sun). **Order: gold, orange, red, pink, grey-violet, in about 20 minutes.** Violet and pink are red light plus more skylight, not a separate paint.
- Limit: strongest 1 % at chroma .185, at most 2 % of pixels on the edge of sRGB. Picture 5 (20 %) and picture 3 (58 %) break this: take their form, not their colour. Picture 6 is just over in its strongest 1 % (.191). 4 and 7 hold it: they are the colour model. Blue hour: single scattering gives about .065 straight up, picture 3 has .16. Goal .065-.115 in the middle (g: a compromise, only one photo).
## 3. Which sky belongs to which choice
Weather and sun stay two separate things; the evening buttons only set both. Every sky must work at every hour. Dates and weather are made up, and the page says so. New names are proposals.

| choice | sky | model | default time and sun (bearing / elevation) |
|---|---|---|---|
| 晴朗 clear | 5-25 % small cumulus as a sheet in perspective, thin high veil | blue of 1 | as now |
| 裂雲 broken (new) | 76-93 %, section 1 | 1, 2 | 20 Oct 09:00, 128 / 38: just left of the nose above the windshield, against the light like 1 and 2 |
| 多雲 cloudy | 95-100 %, grey rolls with lighter seams, no blue; same field, more cover | bands of 1 | any |
| 下雨 rain; 起霧 fog | closed, ragged low pieces, darker base; fog: no form from the ground, the broken sheet from above | none sent | any |
| 火燒雲 burning (new, evening or morning) | broken field lit from below, dark gaps | 4, 6, 7 | sun +2 to -1.5 |
| 黃昏 dusk | same as the chosen weather, sun +5 to 0 | 4 | sun +2 |
| 藍調時刻 blue hour (new) | thin dark streaks, glow strip on the sun's side, reflection on water | 3 | sun -4 to -6 |
| 夜間 night | clouds lit by the moon or by the city from below; no black holes without stars | none sent | 21:00 |

**Sun over the airport (c), Taiwan time; true elevation +2 / -1 / -5**
| date | morning, bearing | evening, bearing | stand (nose 150): morning / evening | runway 10 (092): morning / evening | runway 28 (272): evening |
|---|---|---|---|---|---|
| 27 Jul | 05:32 / 05:18 / 04:59, 70-66 | 18:28 / 18:42 / 19:02, 290-294 | 80-84 left / 140-144 right | 22-26 left / behind | 18-22 right |
| 20 Oct | 06:07 / 05:54 / 05:36, 102-99 | 17:10 / 17:23 / 17:41, 258-261 | 48-51 left / 108-111 right | 7-10 right / behind | 11-14 left |
| 21 Dec | 06:48 / 06:33 / 06:14, 117-114 | 16:55 / 17:10 / 17:29, 243-246 | 33-36 left / 93-96 right | 22-25 right / behind | 26-29 left |
- **Stand: the summer sunset is behind the aircraft and no cockpit window shows it.** From October to winter it is in the first officer's side window (the captain sees a corner through the far side). Ahead there are only pink clouds and the blue-grey shadow of the earth: draw that, no false fire.
- **Sunrise at the stand is in the captain's left windows for most of the year.** Burning sky there: use the morning, 20 Oct 05:54, 49 deg left. In an evening: the outside view.
- Take-off on runway 10: sunrise ahead, sunset never. Runway 28: sunset ahead. Flying south: evening on the right, morning on the left. At 3 km the sun can be seen about 1.8 deg lower than from the ground (c). Hills on the horizon are not counted.
## 4. Scoring sheet: 10 points each. Pass = every line at least 7, sum at least 80, no knock-out
| # | line | judged by |
|---|---|---|
| 1 | Cover and holes; evening: lit share | tool |
| 2 | Sizes: large, middle, small and torn pieces together | tool, then eye |
| 3 | Edges: sharp towards the sun next to soft ones, no steps | tool (day), eye (evening: the photos are too small) |
| 4 | Light: thin bright rim, soft grey belly, thin parts glow near the sun; evening lit from below | tool, then eye |
| 5 | From horizon to zenith; evening: gold to violet | tool |
| 6 | Colours possible (section 2), nothing over-saturated | tool |
| 7 | Perspective: rows become flat bands at the horizon | tool |
| 8 | Clean: no bands, seam, repeat | tool, plus one full turn by eye |
| 9 | Movement: stands still when the head turns, drifts with the wind, changes slowly, calm with reduced motion | `--turn` (middle difference 2 levels or less), video by eye |
| 10 | One world: sun, cockpit light, ground, water and glass agree; from the ground, climbing, inside, above | eye, four places |

**Knock-outs:** sun in the wrong place; visible repeat, band or seam; swimming; line 6 under 7; anyone who did not make it says "computed" at first glance in more than 2 of 10 blind tries (ours and photos mixed, phone size, 3 seconds). The limits of cost, download and memory are a separate gate.
**Pictures to hand in:** PNG 1828x822, 50 deg high, without cockpit: 裂雲 towards the sun, away, sideways; 火燒雲 at +2, 0, -1; 藍調時刻 at -5, towards the sun. The other choices: same sheet, lines 1 and 5 by eye against section 3.
## 5. The tool (`score/`, Python with numpy and Pillow; own work)
- `judge.py broken|burning|bluehour PICTURE --region NAME` gives the points it can; the lowest value of a line counts. `measure.py` prints all numbers, `--show` the cloud split, `--turn` swimming, `--tile` a map that repeats. Without a region the whole picture counts as sky and the lens is wrong: add an entry as described at the top of `measure.py`. Give `--cloud MASK.png` from the renderer whenever possible: the split by colour takes blue-shaded clouds for sky.
- `test.py`: 11 made pictures with known answers, all found. `judge.py --check`: pictures 1, 2, 4, 6, 7 pass, 3 and 5 fail on colour only, all six of our pictures it judges fail on 2 to 6 lines.
- Weak points: the limits were set from these same photos (2 by day, 4 burning, 1 blue), so their passing proves little; that ours fail and the made pictures are found is the real test. A high score alone does not make a sky beautiful: the blind test decides. The perspective line holds only below the clouds and without bank.
