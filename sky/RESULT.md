# New sky: result after correcting the check
Lane: lanes/t-sky, commits 37d59bf, b33dfbc, 204d076, 4360ea8, b29aa66 on 5fbf3af. Not pushed. Look at: compare.jpg, sky-test.html (4.3 MB, works offline).
**Short answer: evening and blue hour pass the lines the tool can judge. Not every sky does: of the 多雲 day views only 3 of 6 pass in the morning and 0 of 2 at 18:00, and close to or inside a cloud layer it is not at the level of the air photos.**

## Built
- Clouds calculated beforehand (own work, own programs in scripts/sky), stored as round pictures of light and thickness, coloured by tables for each sun height. No photo is used anywhere.
- Weather: 晴朗 少雲 疏雲 多雲 陰天 下雨 起霧. One table gives amount, base, light and the recorded ATIS text. The hour changes only light and colour. All weather is made up.
## Scores (judge.py, 1828x822 from the program; lines 1-8 only; "pass" = every judged line 7 or more)
| 多雲, view | towards sun | away | sideways |
|---|---|---|---|
| 09:18, sun 52 deg | 75/80 FAIL blue 6.7 | 73/80 FAIL perspective 5.8 | 77/80 pass |
| 08:12, sun 38 deg | 77/80 pass | 70/80 FAIL blue 6.5, perspective 5.9 | 73/80 pass |
| 18:00, sun 8.5 deg | 69/80 FAIL cover 6.0, blue 6.0 | 66/80 FAIL cover 6.9, light 5.6 | - |
| 18:31 / 18:40 / 18:45 | 67 / 66 / 67 of 70, pass | not judged | - |
| 晴朗 19:03 (blue hour) | 47/50 pass | - | - |
- So: 3 of 6 morning views pass every line, 3 miss one or two lines narrowly to clearly. At 18:00 the light is too even away from the sun and the glow hides the holes towards it; three rounds of colour tuning did not cure it, the light of the 8 deg pictures would have to be calculated anew.
- Line 9, turning the head: middle difference 0.8 (day) and 1.1 (dusk), limit 2. Reduced motion: 0. Line 10 and all other weathers: by my eye only. Blind test: not done.
## What the check found, now
- A rectangles at 9-10 km: gone in all pictures taken. B sky replaced unasked: 0 changes in 2 x 30 s; with wind it is renewed slowly later. C star overhead: gone. D hour changed the kind of cloud: gone, tested.
- E light: ground, cockpit and windows follow the sky at low sun. Looked at from outside; not measured again, cockpit colour needs another look.
- F above and inside: better (glow, haze line), NOT solved, see next part. 陰天 smears, turquoise, brown night: gone by eye. ATIS text agrees, tested. Test page: all 16 views measure, fog included.
## Not good enough
- Tops seen from close by (3,700 m over 多雲) are soft and waxy, with speckled edges. In the last 300 m below the base clouds stretch into streaks; inside it is an even beige for seconds. The photos a03, a04, a10, a11 are not reached there. At 10,000 m it holds up.
  Needed: real volume near the eye (short march in a small 3D cloud, estimate 2-4 ms more) or much finer pieces with height.
- The sun disc from 4,300 m is still only a dot in a large glow. No towers, no 雷雨, no cloud shadows on the ground.
- 少雲 and 疏雲 do not burn at sunset: their clouds are too low. That is right in nature.
## Cost
- Download: 115 KB 晴朗, 531 少雲, 591 疏雲, 638 多雲, 360 陰天 (limit 700). All files together 5.5 MB. Memory 3 to 16.4 MB seen, limit 24 (tested for every pair).
- Estimate for a window full of sky, 1828x822: .008 ms per instruction + .0153 per read, fitted to the numbers of the check. Limit 2.5.
| case | ms | case | ms |
|---|---|---|---|
| 晴朗 day / night | 1.1 / 1.8 | sky changing, day | 2.8, with low clouds 3.3 OVER |
| 少雲 陰天 day / night | 1.7 / 2.5 | sky changing, night | 3.7, with low clouds 4.2 OVER |
| 疏雲 多雲 day / night | 2.3 / 3.1 OVER | above the layer: sky + tops | 1.4 + 2.1 = 3.5 OVER |
- Night counts the moon disc for every pixel; without it 多雲 at night is about 2.4. In the layer about 2.2 for the sky, up to 5 with tops and inside. The cockpit covers part of the window, so real cost there is lower.
## Checks
- 560 unit tests and the asset check pass. Browser: desktop, landscape, scenery, network weather, slow, offline, lost pass. (weather failed once because my test setup was wrong, then passed.)
- **network:outside fails** (4 of 4 runs; base passes 3 of 3): when an outside view is opened at once, 2.9 MB of other files arrive meanwhile (limit 2 MB, base 0 to 1.3). It opens as fast as before (17.6 s; base 15.9 to 17.8). Cause: the small first sky files shift the order. Starting the sky later passed once in 4 tries. Not hidden: test and limit are unchanged.
- Build from nothing (colour scripts updated before the last step): 137 of 143 files equal, 6 differ; the raw pictures differ by rounding only. Lost graphics context: comes back with the same sky.
## Joining (tried with a dry merge from 5fbf3af; nothing of others was changed)
- Take only the five commits, not the lane's older base. Order: outside lane, take-off, then sky, then lighter world.
- Outside lane t-surround: conflicts in code, environment, environment-logic, environment-outside. Hot-air lane t-haze: none in src.
- integrate4 and take-off (takeoff-c): conflicts in app, code, environment, environment-shaders, progress-logic, plus documents and the asset list. Keep `low`, `ambient` and shapesOnGpu of environment.mjs from there. The sky reads eye height, so take-off needs no extra call; saved settings hold the weather id: 多雲 is now id broken, an old saved cloudy shows as 陰天.
- Lighter world: this replaces its step 1 (cloud march, sky 3.2 ms). Its step 2 (outside at .75 size) cuts the sky by .56, which would bring every case on the ground under 2.5 ms. Do it after the sky.
## The phone must still prove
- Milliseconds with sky-test.html (測試速度, about 95 s), above all 多雲 at night, the change of sky and the two views above clouds; heat after 10 minutes; no banding on its screen; no stutter when the sky changes.
## Sun
- The date is fixed in late July. Sunset is at about 293 deg, behind right of the parked aircraft: not visible from any cockpit window. After take-off on runway 28 it is about 21 deg right of ahead. Sunrise is in the left window. In autumn it would differ; that choice is open.

## My review of compare.jpg (23 December, 14:10 UTC)
- 18:45 and 18:00 toward the sun: at the level asked for; large step over the old sky.
- Noon 晴朗: thin clouds look combed, like hair, and cover too much for "clear"; blue a little pale. Blue hour: the same dark hairs on top. 陰天: grainy, like noise, not enough soft large forms. Fix these three together with the 18:00 light.
- Date: leave July until the page can follow the real date (#50); then the sun is where it is that day.
