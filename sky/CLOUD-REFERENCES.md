# Real clouds against ours (research, 23 December; no project code changed; ours = commit b29aa66)
58 open pictures in sky/ref/open/<group>/ + sources.json (look and measure only: never into the game or the repository). Sheets, real above and ours below: sky/refwork/sheet-<group>.jpg. Tools and numbers in sky/refwork: num.py, size.py, elem.py, air.py, ours_t.py, ours_w.py, sig.py, *-out.json, interim-notes.txt.
Marks: [M] measured, [C] calculated from our recipes or pictures, [E] judged by eye, [G] my guess. New parameter values are all [G]: starting points, none of them rendered yet.

## 1. The owner's three remarks
**Too dense: true for the middle layer and the closed sky, for cumulus only at the rims.**
- Ours [C]: of the part of the sky that has cloud, this share lets under 5 % through: broken .61, grey .58, few .54, scattered .52. Vertical optical thickness sigma x H: broken 8.8, grey 7.7, few 17, scattered 15.6, scud 10.8. ISCCP classes (isccp.giss.nasa.gov, Dcloudtypes.gif): altocumulus and cumulus under 3.6, stratocumulus and altostratus 3.6-23. (Satellite averages; the core of one cumulus may be thicker.)
- Cloud with NO blue coming through, same test on photo and ours [M]: altocumulus real .06 .06 .23 .27 (one dense patch .70), ours .22 at 18:00 and .41-.65 by day. Cumulus: real .20 .52 .57 (a far row .03), ours .27, so cumulus cores are fine.
- Blueness of the bellies [M]: real altocumulus .025-.037, ours .014-.016. Width of the edges, middle value [M]: real altocumulus .44-.65 deg (tele picture .26), ours .35-.39; cumulus real .36-.54, ours .31-.35.
- Change (recipes.py): sigma broken2 .022 -> .009, fair .030 -> .018, few and scud .040 -> .025, grey .018 -> .010; soft broken2 .36 -> .6, few .26 -> .4, fair .30 -> .45; fine .09-.14 -> .05. Then cover broken2 .67 -> about .72 so that it stays BKN. Check [C]: sigma x .4 on the present broken doubles the cloud that lets over 25 % through (.21 -> .42).
- Cover is not thickness. Songshan 06-18 local, 22,318 full hours: BKN or OVC at any height 72.7 %, but below 3,000 ft 22.0, below 6,500 ft 49.6; in 18.0 % the lowest BKN is at 10,000 ft or higher. (Earlier notes said 64.5 / 20.7 / 44.5 / 14.6: wrong, 8 hours were added to a column that is already local. CLOUDS.md section 3 is right.) So thin and high cloud must carry the cover; dense low cloud is the rarer case.

**Too close: not because our pieces are too wide; low base, hard detail and strong relief do it.**
| one puff, degrees across (elem.py) | near 10 deg | near 20 deg | near 45 deg |
|---|---|---|---|
| real altocumulus (5 pictures) | 2.0-3.3, two 9 and 21 | 2.3-3.8, one 6.5 | 1.8-3.9 |
| ours, broken (4 views) | 2.0-3.2 | 2.0-7.2 | 3.0-7.7 |
| real cumulus (4) / ours few 15:30 | 2.7-9.5 / 2.9 | 3.9-19 / 2.7 | 4.0 / 5.0 |
- In metres [C] half of our cumulus cover comes from clouds wider than 235-465 m (few), 300-1,200 m (scattered). Oklahoma, measured: clouds of about 1 km give most of the cover (Berg and Kassianov 2008, pnnl.gov). So do not shrink cumulus for physical reasons.
- What makes ours look near: (a) rims .6-.8 of the real width with crisp grain on them (`crisp` .8 for broken); (b) altocumulus drawn as piled heads with a bright rim and dark belly: rim to belly 1.85 at 18:00, real 1.32-1.59 [M]; it reads as stratocumulus at 3,000 ft [E]; (c) few stands at 760 m, where any cloud over 400 m is 30 deg wide overhead.
- **Raising the height in PRESETS does not help: layOut() scales the whole picture with the base, so degrees stay the same.** What counts is cells / z0 in the recipe: few 1150/760 = 1.5, fair 1500/1500 = 1.0, grey 1.0, broken2 800/2700 = .30.
- Change: broken2 H 400 -> 220, cells 800 -> 500, waves 1500 -> 900 with weight .55 -> .9, turb weight 1 -> .5 (regular small rows instead of lumps), crisp .8 -> .3. few: cells 1150 -> 750 (our choice for the eye, not nature), and no cloud wider than 25 deg above 35 deg height: choose another `seed` or turn until that holds.

**Only one kind: true.** Right counts: no layer 0.9 %, one 14.1, two 23.0, three 57.9, four 4.2. Two or more in 85 %.
| weather | now | wanted | extra cost [C] |
|---|---|---|---|
| 晴朗 | cirrus | thin cirrus, now and then 1/8 far small cumulus (scud near the horizon only) | about +62 KB, +.4 ms |
| 少雲 | cumulus + cirrus | same, cirrus thinner | 0 |
| 疏雲 | 2 heights of cumulus | + cirrus (high=None -> 'cirrus', veil .5) | 591 -> 667 KB, 2.3 -> 2.5 ms |
| 多雲 | scud + altocumulus | + cirrus in the gaps, veil .4, picture at 1024 instead of 1536 | 638 -> about 680 KB, 2.3 -> 2.5 ms, +1.4 MB |
| 陰天 雨天 | slabs + sheet | + scud before them, darker and torn in rain | +62 KB, 1.7 -> 2.1 ms |
- The shader has the three places already (LAYER 3 reads, HIGH 1, FRONT 2) and each has its own movement (uMove.xy, uMove.zw, uFrontMove). Cost by the fit in RESULT.md (.008 ms per instruction, .0153 per read): one more HIGH = 1 read + about 20 instructions = .18 ms. Memory: highest seen 16.4 + 3.1 MB < 24.
- Not solved by this: night is already 3.1 ms for 疏雲/多雲. First draw the moon disc only near the moon (about -.7 ms, RESULT.md).
- Own light for each layer: cirrus has it (table 4). Table 1-3 are shared by layer and scud; one factor for scud (it goes grey first at dusk) is enough [E]: picture KSC-2012-5244 has the upper layer pink while the lower is grey.

## 2. Groups, by effect for the eye
**A. Overcast (11 pictures). Strongest fault: our closed sky is upside down.** Real: one soft grey, folds and bands mostly 3-14 deg wide (ours 2) that meet at the horizon; gaps in the lower layer are LIGHTER. Ours: dark blots with hard rims, because gaps show a dark sheet.
- [M] Strength of forms .6-1.6 deg: real .003-.007, ours .017; 1.6-5 deg: real .003-.008, ours .016. Lightness from 30 down to 7 deg height: real .84-.92 -> mostly .68-.76 (darker downwards), ours flat .78 -> .79. Colour: real .003-.028 bluish, ours .002.
- Change: make.py line 58 `t4 = t0*[.55,.57,.60]` -> about `.88,.89,.91`; t0 falls to .55 of itself (light, not lightness) from 30 deg to the horizon; punch high 1.6 -> .7; SHUT gamma 1.40 -> 1.15, grey .8 -> .6; recipe grey: cells weight .7 -> .2, waves 2100 -> 3500 weight 1.0, soft .45 -> .8, fine .10 -> .03; thin.py sheet(): small .10 -> .03, rolls .09 -> .14. Files get smaller too.
**B. Thin cirrus, blue (11).** Real: one spine, threads leave it to ONE side and fan out, widths from hair to broad band, soft veil between; large parts empty. Ours: equal white parallel strands.
- [C] our cirrus covers .57 of the dome with over 5 % (.27 with over 15 %). [M] On the same blueness test the share of open blue is alike (ours .46-.51, real .37-.61), but those photos were chosen because they show cirrus. So "covers too much for 晴朗" is a judgement by eye; the wrong SHAPE is certain. Edges: ours .33 deg, real .33-.82. Blue at 30 deg height: ours lightness .67-.69, real .42-.68 (ours at the pale end); at 3 deg ours .86, real .58-.72: too bright near the horizon.
- Change thin.py cirrus(): `where` threshold .60 -> .78; final `o - .10`, clipped at 0 (.57 -> .27 of the dome [C]); threads stretch 26 -> 9, slope 2.1 -> 2.8; fine .15 -> .06; hooks .5 -> 1.0; fold amplitude 420 -> 1500 m. Better [G]: draw 12-20 spines and smear small dots along a curve whose turn grows with distance (fall streaks). skies.py veil clear .85 -> .6, few .6 -> .45; horizon glow of the blue by about a quarter down.
- Blue hour: same picture, so the same hairs, now dark. Dusk clouds darker than the sky are right (KSC-2014-3456), but soft and few.
**C. Close to the tops, by aircraft (13).** Real: heads one behind another, each with shade, haze between; near tops change from hard cauliflower to wisps in one cloud (C-110759595).
- [M] burnt white (luminance over .9): real 0-3 %, ours 48 % at 3,700 m, 34 % above few. Shade in real clouds 100-160 grey-blue. Horizon: ours one hard line, a step of .14 in lightness within 1 % of the height; two real .02, two .09-.12.
- Fixable now (TOP_FS): `lit*lit*4.` -> about 1.8 so that lit tops end near 230; o must fade over the last .1 of the depth instead of stopping (speckled rim; `grain*.03` does it); haze end uSlab.w shorter for tops so that the last 2 deg melt; add a second read of height towards the sun for shade between heads (+.02 ms and about 10 instructions).
- Just under the base (C-106552877): a plain soft ceiling. Ours at 2,600 m still shows small torn pieces: fade `fine` out under 300 m distance [E].
**D. Broken cloud away from a low sun (7).** See 1. Real at 6-19 deg sun: grey-blue pieces, faint warm rims, light uneven: whole parts of the sky stay unlit (AFRC2023-0106-050). OPEN[5.5]: fillin 2.4 -> 1.6, flat .9 -> .75, sunmore 1.05 -> 1.2; add a slow unevenness (30 deg) to the sunlight.
**E. Cumulus by day (5), dusk (3), night (4).** Real: flat bases at ONE height, heads above, few holes; far ones pale through haze (KSC-02pd0448: lit to blue 1.46). Ours: lace with holes. few: erode .62 -> .35, base 16 -> 10, gamma .62 -> .5 [G].
- Night: clouds near lamps orange (140,99,72), brighter towards the lamps, ours even grey (70,70,74) [M; long exposures, old lamps, so only half way]. make.py line 73 t2 (.0215,.0190,.0172) -> (.024,.0185,.0145), and .35+.65 -> .2+.8 towards the horizon.
**F. Rain, far cumulonimbus (4).** Real base: large torn dark shape, lighter curtain of rain below; detail .002/.005 of the width, ours .015/.020 [M]. Scud before it, torn (erode up), 20 % darker. Far cumulonimbus: flat colours, only the outline is sharp. One picture on the horizon in July and August, 13-17 h (own count of CB/TCU 23-37 % then); not in the present files.

## 3. What needs real volume near the eye
Flat pieces cannot give: passing between heads, parallax under 1 km, going into a wall. Two ways:
1. **Short march near the eye, far clouds stay as they are.** Nubis Cubed (Schneider, SIGGRAPH 2023, advances.realtimerendering.com/s2023) draws under 200 m and beyond in two passes, the near one at a quarter of the points, and saves about half. Phone: one maker reports Adreno 540, 300 ms for 64 full steps, 40 ms after tuning, 60 frames at 320x180 (80.lv, "Creating Volumetric Clouds for Mobile"). Toft and Bowles (arXiv 1609.05344): 8 steps at quarter size with jitter 2.4 ms against 298 ms (GTX 1080). For us [G]: 10 steps up to 2 km, one 3D tile 128x128x32 (.5 MB, 100-200 KB), half width and height: 1-2 ms in place of the 2.1 ms of the tops. Risk: grain without smoothing over time.
2. **Puffs as small pictures.** Harris, GDC 2002: clouds of lit particles, drawn into impostors that are redone only when the view is off by about .15 deg; inside a cloud at a quarter of the size; 3-5 times faster. For us [G]: 30-60 puffs from one drawn sheet, half size, about five on top of each other: .6-1 ms, under 100 KB. Risk: cotton balls; needs INSIDE_FS for the inside.
Recommendation: first C (cheap), then way 2 as a trial on tops, way 1 only after the "lighter world" work.

## 4. Order of work
1 grey sheet (A) and sigma/soft/crisp (1); 2 cirrus (B); 3 cirrus behind 疏雲 and 多雲, scud before 陰天; 4 burnt tops and rim (C); 5 light at 18:00 (D); 6 night colour; 7 near volume. Steps 1-3 need new drawings, step 4 only shader text.

## 5. Not found, or weak
- No picture inside a cloud, none taken in Taiwan by day with natural colours; humid cumulus come from Florida. Only ONE altocumulus picture with the sun at 5-12 deg and a known side view; the others have 19 deg.
- 27 of the 36 Commons pictures are by one photographer with phones, eastern USA: phones lift shadows, so colours and contrasts are soft evidence. Lens and horizon of several pictures are guessed (degrees +-15 %). The proxy for blue coming through mixes haze with cloud.
- WMO atlas read for facts, nothing saved. NOAA library refuses automated access (403), Openverse was used up for the day: both left alone.
