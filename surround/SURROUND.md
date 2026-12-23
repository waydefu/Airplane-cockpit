# Around Songshan: ours against public data

Read on 2026-12-23. Research only; no clone was changed. Not for navigation.

Frame of `src/airport-logic.mjs`: u along runway 10 from its threshold, v to the south (north is negative), metres. Heights are above sea level; the runway lies at about 4.1.
**Checked a second time on 2026-12-23 by another method.** Everything changed or added then carries **[2]**; section 0 sums it up.
Marks: [M] measured in the data, [C] calculated, [E] estimated, [?] nothing found.
Code lines refer to `lanes/integrate-outside` at e270ae7. `lanes/t-airport` (f8ebaab, with uncommitted changes) has the same sketch at other lines, given as "t-airport:". **[2]** Those moved by up to 30 lines between the two checks: search for the quoted name, not the number.

**Short answer**
- The motorway is about 455 m too far north at the middle of the runway: ours v -838, real main line -383, real southern viaduct only -297.
- It is not one deck. It is two carriageways, mostly on an embankment there, with one viaduct on each side.
- **[2]** Main road surface at mid-runway: 9.4 m above sea level, 5 m above the runway.
- Two rivers do not normally show together, because the sketched river is only in the fallback horizon. But motorway and houses of the city picture were placed by the sketched river, so they stand in the real one.
- When the aircraft leaves the stand, motorway, bridges and all buildings fade out by 420 m. After take-off nothing replaces them.

**The builder must do this first [2]:** convert `lines.json` into the scene with the turn of 0.22 degrees (section 0, point 1). Then replace the sketched river and motorway by these lines and rebuild the city picture once. Do it after t-airport is merged, because that lane changes the same file. The motorway mesh comes next, southern viaduct first.

## 0. Second check [2]

| What | Second method | Result |
| --- | --- | --- |
| Conversion of coordinates | Own code: geodesic (Vincenty) from threshold 10 and Krueger series for TWD97, against the published thresholds | Runway 2605.3 m, 92.22 degrees. At most 0.9 m from the first conversion between u -3000 and 5000. Right. |
| Motorway, main line | 82 hundred-metre posts of the freeway bureau (data set 95016) | Median difference 1.5 m, largest 6 m. At u 1295 the post is at v -384. Right. |
| Viaducts, streets, bridges | Sentinel-2 2021 picture under the lines | Fit within a pixel (10 m). Right. |
| Streets | Lamps of the parks office (128270) | Most lines within 6 m. 堤頂大道, 北安路, 新生北路 and 民生東路 are 10-15 m off the middle of the lamps. |
| River | Ground below 0.4 m in the official DTM, and water index from Sentinel-2 | Banks within 5-15 m. At u 1302 the river is v -735 to -605, not -740 to -585. |
| Houses in the river | Rerun, counted against the DTM and WorldCover | 1,114 in the Keelung River and about 1,270 in parks: confirmed. |
| Building heights | GHS medians recalculated | Same values, but see section 3. |

**Errors found and corrected**
1. **Turn of the scene.** The scene's axes point to 092.00 (`src/environment-logic.mjs:9`), the runway to 092.22. `a = u - 1362.6, b = v - 300` alone is 5 m wrong at the runway ends, 7 m where the river crosses the runway line and 15-17 m at u 5000 and -3000. The real ground is placed by latitude and longitude, so a motorway shifted that way would leave its own ground. Formula in section 5 and in `lines.json` (`toScene`). The comment "whose axes are the same" in t-airport `scripts/build-terrain.mjs:192` has the same small error.
2. **Height of the main line is known after all.** The posts carry heights. On embankments they are 22.9 m above the DTM (spread 0.2 m), which gives the road surface to about 1 m. Between u 0 and 1040 it runs 9-12 m above sea level over ground at 4-5 m, so it is on a structure. East of u 4300 it rises to 17 m.
3. **The southern viaduct changes sides.** It crosses the main line at u about -1100 and -400. The main line lies at 17.7 m and 8.2 m there, so if the viaduct passes above, one height of 15 m for the whole length is impossible: about 24 m or more at u -1100 [E].
4. **Two street flyovers were missing.** 濱江跨越橋 N and S, 510 m long, 5.5 m wide, one lane each, on both sides of the southern viaduct from u 126 to 637.
5. **`lines.json`:** one river area was there twice, and two false inlets were removed (a pond near u -400, houses near u -1100).
6. **Sketched motorway** between u 500 and 2000 lies at v -676 to -838, not -823.
7. **Credits:** the WorldCover line lacked its years; the picture lacked the government statement.

## 1. Sources and licence

### Government data
Licence: 政府資料開放授權條款－第1版, https://data.gov.tw/license (dated 中華民國104年7月27日; read 2026-12-23). Exact wording:
- 二(一): 「授權使用者不限目的、時間及地域、非專屬、不可撤回、免授權金進行利用，利用之方式包括重製、散布、…編輯、改作」
- 三(二): 「…應以符合附件所示「顯名聲明」要求之方式，明確標示原資料提供機關之相關聲明；未盡顯名標示義務者，視為自始未取得開放資料之授權。」
- **[2]** 三(一): 「…應以尊重第三人著作人格權之方式利用之」; 二(四): patents and trade marks are not covered.
- 四(二) states that it is compatible with 創用CC授權 姓名標示 4.0 國際版本.
- 附件: 「提供機關／單位 [年份] [開放資料釋出名稱與版本號] 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license」

**[2]** Page and all data set pages below were opened again on 2026-12-23. Every one shows licence 1, free of charge. The quotes are right.

So every data set used needs its own statement in `NOTICE.txt`. Without it there is no licence.

| Short name in lines.json | Provider, data set (data.gov.tw/dataset/...) | Used for |
| --- | --- | --- |
| NFB **[2]** (the provider is the survey centre, not the freeway bureau) | 內政部國土測繪中心, 國道及省道(含快速公路以上等級)道路中線, 1151110 (73232) | motorway lines |
| POST **[2]** | 交通部高速公路局, 國道百公尺里程樁 (95016) | check of the main line, height of its surface |
| ROAD | 臺北市政府工務局新建工程處, 寬度超過8公尺道路GIS圖資, 2025-09 (156810) | street lines and widths |
| BR | same office, 橋梁資訊 (145817), 隧道資訊 (128938), 地下道 (128939) | bridges, underpass |
| RIV | 臺北市政府工務局水利工程處, 河川區域線 (121642), 河濱公園 (143902), 堤防起迄點位 (121985) | flood line, park names and official areas |
| DTM | 內政部, 2026年版20公尺DTM (178729), already in the project | ground heights |
| PERMIT | 臺北市建築管理工程處, 建築執照套繪圖 (151936) | floors, a sample only |
| not in lines.json | 臺北市政府工務局公園路燈工程管理處, 臺北市路燈位置分布圖 (128270) | lamp heights in 濱江街, check of streets **[2]** |

### Other data
| Short name | Source | Licence |
| --- | --- | --- |
| WC | ESA WorldCover 2021 v200 classes and the 2020 and 2021 Sentinel-2 composites, already in the project | CC BY 4.0; use the text in `public/scenery/taiwan/NOTICE.txt`. **[2]** https://esa-worldcover.org/en/data-access: "provided free of charge, without restriction of use", with "© ESA WorldCover project [year] / Contains modified Copernicus Sentinel data ([year]) processed by ESA WorldCover consortium" |
| GHS | GHS-BUILT-H R2023A, European Commission JRC, https://registry.opendata.aws/ghs-built-h/ | "GHSL data are provided under the Creative Commons Attribution 4.0 International (CC BY 4.0) license." **[2]** Read there again; the page of JRC itself was out of service that day |
| Facts only | eAIP RCSS AD 2.10 and 2.12; designer's page https://www.opacengineers.com/projects/SunYatSen | nothing copied except single facts |

### Not used
- `www.tgos.tw` (surface and terrain model files) refused automated access in earlier work, so it was left alone.
- **[2]** `tisvcloud.freeway.gov.tw` (road sections, 166264) broke off the connection; it was not tried again.
- OpenStreetMap was not used. The two map screenshots were only looked at; no number comes from them.
- Nothing military is named or measured.

## 2. Which layer draws what

| Layer | Contents | When it shows |
| --- | --- | --- |
| Real ground, `src/land.mjs` | river, colours, heights, a pattern that looks like houses; no buildings, no bridge, no motorway as an object | always, once loaded |
| City picture, `city-*` | houses, trees and the sketched motorway; no river | full up to 90 m from the stand, gone at 420 m (`src/environment.mjs:18`, `:325`) |
| Airport ground picture, `ground-*` | pavement and, outside the fence, an invented street grid; radius 700 m from the stand | eye below 60 m above the apron (`src/environment.mjs:20`, `:326`) |
| Airport mesh | airport objects | always |
| Horizon picture, `pano-*` | hills, city, sketched river and sketched motorway | only when the real ground cannot be loaded |

| View | River | Motorway | Buildings | 濱江街 |
| --- | --- | --- | --- | --- |
| At the stand | real ground: right | city picture: wrong place | city picture: invented, some in the river | airport ground picture: invented grid |
| Taxiway W, over 420 m from the stand | real ground: right | missing | missing | invented grid within 700 m of the stand |
| After take-off, above 60 m | real ground: right | missing | missing | only as satellite colour |
| Fallback | sketch: wrong | sketch: wrong | invented | invented grid |

### Contradictions between layers
1. **Houses in the river.** Houses are kept 205 m from the sketched river only (`scripts/build-terrain.mjs:359`). Rerun with a constant ground height of 4 m: about 1,100 houses stand on real river water and about 1,250 in riverside parks. Not all of them fall inside the picture. [C]
2. **Motorway in the river.** From u 500 to 2000 the sketched motorway lies at v -676 to -838 **[2]**. The real river lies there at about -760 to -370.
3. **Second river in the fallback.** It lies about 320 m north of the real one at mid-runway, and in the west (u -1500 to -500) it runs where the motorway and the city are.
4. **Embankment removed.** The level box of the airport starts at v -330 and blends over 500 m (`scripts/land/taiwan.json:19`). It flattens the motorway embankment to 4.0-4.3 m where the DTM has 8.5-10.5 m. It also lifts the river at u 2000-2900 to about 4 m; the DTM has about -0.4 m.
5. **Embankment hidden near the stand.** While the airport ground picture shows, `src/land-shaders.mjs:59-61` holds the land at or below airport level to 720 m from the stand and blends to 1,100 m. Correct heights alone therefore do not bring the embankment back.
6. **Order after take-off.** On the extended runway line the river really comes first (u 3185-3295), then the motorway (u about 4130-4260). The sketch has motorway u 3235, then river u 3425.

## 3. In the order a person sees it

| What | Real | Ours now | Accuracy | What to do |
| --- | --- | --- | --- | --- |
| **At stand 88** | | | | |
| Direction of the motorway | From the present scene position (heading 150 true) the part east of u 2000 lies at bearing 51-93, so in the left windows. The nearest part is behind the aircraft. [C] **[2]** With the published heading of stand 88 (about 182 true) all of it is 89 degrees or more to the left and mostly behind: hardly visible until the aircraft turns. | bearing 33-111 for the same part | 1 degree | move the lines |
| Size of the motorway | An assumed deck at 15 m rises only 0.1-0.6 degrees above eye level. **[2]** The main line (9.4 m) is at eye level (8.7 m) and stays behind the southern viaduct and low houses. | about 0.1-0.3 degrees | depends on [E] height | position matters more than detail; no fine modelling. **[2]** From the ground only the southern viaduct counts |
| Buildings beyond it | 大直 median 13 m, 大彎 23 m, 內湖 north 13 m (GHS 2018) | houses 3.4-5.6 floors, towers from 7 floors, cap 64 m | +-5 m per area [E] | use the area table in lines.json. **[2]** GHS is a mean and too low for new quarters: the permit sample has a median of 25-40 m in 中山, 大直, 大彎 and 內湖. Mix in towers of 8-12 floors there [E] |
| Terminal apron colour | .226 .212 .181 [M] | .118 .117 .108; t-airport .265 .257 .242 | mixed 10 m pixels | t-airport: about 15 % darker and warmer |
| **On taxiway W** | | | | |
| Motorway, southern viaduct | v -268 at u 500, -281 at 1000, -307 at 1500, -264 at 2000 | none | 5 m [E] | own mesh, not a picture |
| Motorway, main line | mean v -370 at u 500, -378 at 1000, -387 at 1500, -290 at 2000 | none | 5 m [E] | same mesh |
| Main line, height | Embankment 8.5-10.5 m at u 1100-2100 and 8.5-15 m at u -900 to -100. **[2]** Road surface: 8.8 m at u 0, 11.7 at 195, 11.0 at 495, 9.4 at 1295, 8.8 at 1792, 9.6 at 2472, 14.2 at 3271 (river bridge). On a structure at u 0-1040. | land shows 4.0-4.3 m near the runway | 1 m **[2]** | embankment as part of the mesh; use `mainDeck` |
| Main line, width | about 28 m over all [E], from line spacing and crest | 30 m deck, one level | +-4 m | keep |
| Viaducts, width and height | width about 11 m [E]; top about 15 m, range 12-18 [E], only east of u -430 **[2]**; no open figure [?]. A ramp of the same viaduct over the river has its top at 17.7 m in the eAIP (58 ft) **[2]** | one deck, top 10.6 m | +-3 m | mark as 示意 |
| Noise walls, parapets, lamps | no data [?] | parapet 1.2 m, lamps 20.6 m, on a single row of piers | none | plain parapet about 1.1 m and lamps about 12 m above the deck [E]; no noise wall |
| 濱江街 | v -269 to -279 for u -290 to 1000, -308 at 1450, -165 at 2241; 40 m wide; below the southern viaduct. Listed lamp heights mostly 10, 5 and 8 m. | invented street grid | 10 m | draw the street and one row of low houses (GHS median 6 m) |
| 濱江跨越橋 **[2]** | two one-lane flyovers, 510 m long, 5.5 m wide, u 126-637 at v about -280 and -261; height [?] | none | 10 m | two thin decks beside the southern viaduct, about 10 m high at the middle [E] |
| Taxiway W colour | .205 .197 .170 [M] | t-airport .276 .264 .242 | grass in the pixels makes it a little dark | t-airport: about 20 % darker and warmer |
| 民族東路 | along the south-west fence, (233,215) to (1082,861), 11 m wide there | invented grid | 10 m | use the line |
| **On the runway** | | | | |
| Runway colour | .072 .072 .067 [M] | .070 .069 .067 | good | keep |
| Grass | .077 .097 .064 [M]; blue may include haze | .062 .084 .022 | medium | less saturated: about .070 .090 .045 [E] |
| Underpass 復興北路 | crosses below at u about 475; portals at v 326 and -163; 677 m long, 22 m wide, 4 lanes | none | 15 m | two ramps, nothing on the runway |
| Bridge at the western end, 大直橋 | (460,-342) to (446,-959), 610 m long, up to 39 m wide, beam and cable-stayed; pylon height [?]. **[2]** It passes below the motorway: the satellite picture shows the motorway unbroken above it, and the main line is 11 m high there | none | 10 m | simple deck, at street level until north of the motorway (v about -410) [E]; pylon only as 示意 |
| **First 90 seconds after take-off** | | | | |
| River | water v -745 to -605 at u 1250 **[2]**, -515 to -370 at 2000, -710 to -600 at 2750; then it bends south and crosses the runway line at u 3185-3295 | real ground agrees within about 10 m | 10 m | keep; fix the level at u 2000-2900 |
| Motorway | crosses the runway line at u 4130-4260 on an embankment, road surface 12.3 m above sea level **[2]** | none | 5 m [E] | the most useful landmark; must stay visible |
| Flood line, south bank | runs with the motorway: v -380 at u 53, -401 at 1583, -234 at 2298, then turns south at u about 2930 | none | 10 m | draw as the edge of the park; crest height unknown [?] |
| Riverside parks | official: 大佳 432,483 m2; 迎風 537,644; 美堤 423,130; 觀山 263,942; 彩虹 270,878. Bank ground 4-6 m. | right colours on the ground, houses on top at the stand | outline 10-15 m; borders between two parks [E] | keep free of houses. **[2]** Our 觀山, 彩虹 and 迎風 areas are smaller than the official ones, so use the land between the two flood lines as the rule |
| Streets | 撫遠街 and 塔悠路 round the east end; 民權大橋 1,036 m long, 25 m wide; 堤頂大道, 舊宗路 | colour only | 10 m | lines are ready |
| South and west | medians: 民權東路/復興北路 19 m, 敦化北路 13 m, 民生社區 12 m, 中山 15 m | none in flight | +-5 m | low blocks per area |

**Building data.** The project already chose the permit outlines plus GHS heights (`route/TERRAIN.md`, section 1.3; `alive/world/WORLD.md`, line 153). That still holds. The permits are a sample: 5,727 records in our window, many without floors. GHS is a mean over cells of about 90 m, so single towers vanish in it. No open data set with every building was found.

**Colours** are linear reflectance, median of the 2020 and 2021 composites. Our values were calculated from the code before light and haze, not read from a screenshot.

## 4. Files

- `lines.json` (14.6 KB): how to get into the scene, four motorway lines, height of the main line, river areas, flood line, parks, bridges, underpass, streets, building table, colours.
- The simplified motorway lines differ from the 50 m samples by about 1 m on average and 4.3 m at most.
- 圓山河濱公園 is only a point: its outline did not come out cleanly. The motorway east of u 5000 and streets beyond u 6600 are not included.
- `compare.jpg`: own drawing, drawn again **[2]**. The airport outline in it is schematic.
- `verify/`: programs of the second check and the first versions of the three files.

## 5. Work list for the builder

**[2]** Scene coordinates, good to 1 m near the airport and 3 m at u -3000, with t = 0.2215 degrees:
- a = (u - 1302.6) cos t - v sin t - 60
- b = (u - 1302.6) sin t + v cos t - 300

60 and 300 are `STAND.along` and `STAND.right`. For a mesh the best way is through latitude and longitude, as the real ground does (`lonLatToEnu`, then `enuToRunway`).

0. **First [2].** Merge t-airport, add that conversion as one function with a test (threshold 28 must come out at a 1242.2, b -295.2 with the present stand), then do 1, 2 and the removal in 3 together and rebuild the city picture once.

1. **River.** `scripts/build-terrain.mjs:186-188` (t-airport:188): replace `RIVER` by `river.areas`; let `river()` return the distance to the bank, not to a middle line. Adjust `:323-326` (t-airport:401-402).
2. **Houses.** `scripts/build-terrain.mjs:359` (t-airport:437): no house between the two flood lines **[2]**, on the motorway strips or on 濱江街. Take typical heights from `buildings`.
3. **Motorway.** `scripts/build-terrain.mjs:392-397` (t-airport:471 onward): remove it from the city picture. Build one small mesh from the four lines, with the embankment as its body and `mainDeck` as its height **[2]**. The southern viaduct has to clear the main line at u -1100 and -400 **[2]**. Order: southern viaduct, main line, crossing at u 4130-4260, the rest. Our guess is 2,000-4,000 triangles. Show it with the real ground in all views, so it neither fades nor appears twice. Keep a corrected copy in the fallback only.
4. **Level box.** `scripts/land/taiwan.json:19` and `scripts/land/fields.mjs:132-134`: north edge at about v -190 and a short blend of about 40 m on that side; the south can stay. Rebuild and check the river level at u 2000-2900.
5. **Ground beside the airport.** `scripts/build-terrain.mjs:327-338` (t-airport:404 onward, `cityFloor` at 415): between the fence and v -400 draw 濱江街 and low blocks instead of the grid; use 民族東路 in the south-west.
6. **Buildings after leaving the stand.** `src/environment.mjs:18` and `:325`: the city picture cannot be stretched, because it was made from one point. Real blocks need the planned city module; until then say in the guide that they are missing.
7. **Colours.** In t-airport, concrete about 15-20 % darker and slightly warmer, grass less saturated. Runway unchanged.
8. **Licence.** Add NFB, POST, ROAD, BR, RIV and, if used, PERMIT and GHS to `scripts/land/sources.mjs`, the matching `NOTICE.txt` and `docs/LICENSE-REVIEW.zh-TW.md`. `tests/land-data.test.mjs:33-36` accepts only listed sources.
9. **Tests.** Motorway at u 1302: main line v -383 +-10, southern viaduct v -297 +-10. No house inside river or parks. River before motorway on the extended runway line. **[2]** Main road surface at u 1295: 9.4 m +-1.

## 6. Open

- Height and width of the viaducts, height of 濱江跨越橋, noise walls, motorway lamps, dike crest and the pylon of 大直橋: no open figure found. That the southern viaduct passes above the main line, not below, is our reading [E].
- The official 2026 surface model for Taipei (data.gov.tw/dataset/178728) should give viaduct and building heights at 20 m spacing. The files are at `www.tgos.tw`; the owner would have to download the file 分幅_臺北市20MDSM(2026) by hand.
- The scene stands at about (1362,300); the published stand 88 is (1392.9,275.6). t-airport still had the old scene position on 2026-12-23 but knows the published one. Angles above are for the present scene position unless marked.
- **[2]** Colours of ours in t-airport were not calculated again, because that lane is still being changed. The satellite values were: runway, grass and terminal apron agree within 0.005 (taxiway W not checked again); mid-river is .049 .066 .057, so the value in `lines.json` is now .055 .072 .062.
