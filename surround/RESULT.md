# Airport and its real surroundings: result

Clone `WORK/lanes/t-surround`, branch `lane/t-surround`, on top of integrate-outside 5fbf3af.
Commits after 5fbf3af: 591900b airport plan joined, fc9f804 surroundings, 513cd03 baked files. The middle one alone fails the test of the manifest. Nothing pushed. Everything is baked once, at full quality (`manifest.json`: `draft: false`).

## READ FIRST: the scene now starts at stand 88
`takeoff/PLAN.md` and `takeoff/WAVE-A.md` say "the scene keeps its origin". This lane does **not** keep it, because the airport had to be baked anew anyway:
- `STAND` in `src/environment-logic.mjs` is the flight deck on stand 88 as published: heading 182.22 true (187 magnetic; 150/155 before), its axes parallel to the runway (92.22), `groundAround` is the identity.
- Whoever sits in the captain's seat looks at the terminal, Taipei 101 is 20 degrees to the left, the motorway is behind the tail.
- takeoff-base's `scene-frame-logic.mjs` takes everything from `STAND`, so it should follow (PARKED_TURN becomes 0). Its **tests** have 150/155 written in: update them. Not tried here.
- One conversion between runway frame and scene: `runwayToScene()` / `sceneToRunway()`. Do not write another.
- The outside view "航廈側" is now called "右側" (id `outTerminal` unchanged, saved states still work): the terminal is ahead, not to the right.
- Clouds keep their own axes, so their files are the old ones, byte for byte.

## Numbers
| | published site 0ba7cc2 | integrate-outside | now |
|---|---|---|---|
| Airport mesh, triangles / vertices | 18,588 / 31,841 | same | 22,256 / 39,837 (+19.7 % / +25 %) |
| of which motorway, bridges, houses beside it | - | - | 3,690 |
| Draws | | | +1 (part group 4) |
| `rcss`, all | 10.28 MB | 11.11 MB | 9.52 MB |
| `rcss`, normal visit (without `pano-*`) | 10.28 MB | 9.19 MB | 7.81 MB |
| `scenery/taiwan`, whole folder | - | 4.38 MB | 4.36 MB |
| GPU memory of all `rcss` pictures | | 64.0 MB | 64.0 MB |

A normal visit does not load all of `scenery/taiwan` at the stand. Triangles in the city picture are not drawn, they are baked.
Frames per second on a phone: **not measured**.

## What changed
- `scripts/surroundings.mjs` data and rules (motorway, streets, flyovers, bridges, underpass, quarters, where nothing may be built); `scripts/surroundings-mesh.mjs` the meshes. Positions from `lines.json`. Main line: heights of the hundred-metre posts. Viaducts, flyovers, bridge decks, parapets, lamps, piers: 示意, said in REFERENCES.
- The motorway, 大直橋, 民權大橋, flyovers and the approach of the underpass are a mesh that is always drawn. The city picture has holes where they show through.
- Real river, parks, streets, dikes in the city picture and in the ground; the sketched river and motorway are gone. Houses follow the heights per quarter.
- `scenery/taiwan` rebuilt: the levelled box of the airport no longer lifts the river or flattens the embankment (`scripts/land/taiwan.json`, `highestLand()`).
- Colours against Sentinel-2. Pavement: few thin sealed cracks, slabs of 5 m (示意, no public figure found), rubber at the touch-down zones, soft stains. Grass without blotches.
- `src/sun-lid-logic.mjs`: with the new heading the afternoon sun came through the slot of the visor; closed, tested for all headings.
- Credits: NOTICE files, credits on the page, REFERENCES, LICENSE-REVIEW. No OpenStreetMap, no commercial map.

First visit in the browser, measured the same way: 22.6 MB (integrate-outside) -> 21.5 MB (now).

## Tests whose expectation changed, and why
- `tests/airport-layout.test.mjs`: limit of triangles for the airport 18,588 -> up to +20 %, vertices likewise, part groups 1-4, draws +1: allowed by the task, for the motorway. The airport without it keeps the old limit.
- `tests/environment.test.mjs`, `airport-plan.test.mjs`, `traffic.test.mjs`: heading 182.22 instead of 150, Taipei 101 now on the left, places of the town moved because real streets and dikes lie there; the row of houses may stand up to 62 m from the fence (45 before), because of 民族東路.
- No test was removed or skipped. New: `tests/surroundings.test.mjs`, a motorway part in `tests/browser-land.mjs`, river and motorway in `land-data.test.mjs`, all headings in `materials.test.mjs`. The rules were broken on purpose to see them fail: heights of the main line, level of the apron, building near water, piers on the road, faces turned round, a gap between two stretches, a pier on 大直橋, the 0.22 degree turn, building without rules, old ground files.

## How to join onto integrate4 (40848c1)
Trial merge done in a throw-away clone, not resolved to the end. Common base is d7f9283, so the merge brings all of integrate-outside too. Conflicts in 7 files:
| File | What to do |
|---|---|
| `src/environment.mjs` | Keep both. Imports: `VEHICLES, createTraffic` and `createAmbient, flashingLamps`. Theirs still drives the vehicles on routes in the old frame (`makeRoute`, `runwayToEnu`): **drop that**, take our `traffic` and `moveTraffic()`, and give their `ambient.setMovers()` the vehicles as `{x, z, radius}` kept up to date in `moveTraffic()`. `put` here is `place` there |
| `src/download.mjs` | `const name = known || storedAs(href)`; keep their `distrust()` |
| `styles.css` | keep both; our part is `.credits` and the summary in `.gate-body` |
| ARCHITECTURE, MANUAL, REFERENCES, WORKLOG | keep both. MANUAL row "場景": their text plus our two sentences on motorway and houses |
Their rule "draw only what can be seen" uses the bounding box of each part; the motorway group has one, so nothing extra is needed. Not run after joining.
Other lanes:
- **t-pavement**: apron concrete .217 .203 .176, W .218 .205 .175, runway .077 .076 .071, touch-down zone .059 .059 .056 (linear); slabs `APRON_SLAB` = 5 m. It should cover W, the runway and stand 9, see "Still wrong".
- **t-tug**, takeoff-base: places through `runwayToScene()`; see the top.
- After moving `STAND` again everything but the clouds has to be baked anew (20 minutes with 2 threads on this shared machine).

## Found on the way
- Lane t-airport moved the marshaller beyond the nose road, but its browser test had never been run. On a phone held upright the view "正前方" no longer showed the marshaller. The view now stands further back on such screens; `tests/outside.test.mjs` checks five screen shapes.

## Still wrong in the pictures
- **Ground away from the stand is smeared**: stand 9, taxiway W (yellow and red streaks), edge lines at mid-runway. The ground picture is made around stand 88. t-pavement has to draw these surfaces sharply.
- The runway at line-up is sharp but plain: the land shader draws it without rubber and without the number 10. The rubber is only in the ground picture near mid-runway and in the bake.
- **No houses away from the stand** (separate city module, not started). At 300 and 1,000 ft the city is a flat pattern of roofs. The land right below at 300 ft is brown and blurred.
- Shaded fronts (terminal at noon, the sides of the motorway) look dark and bluish. The terminal faces north, so shade is right, the tone is too cold.
- Piers stand every 100 m (main line) and 170 m (viaducts) to save triangles, too few for a real viaduct. 大直橋 has no pylon. The arrester bed is simple.
- Joints of the slabs look thick close up from outside, with a faint purple tint from the compression.
- From the seat the view is emptier than before: the front of the terminal is about 280 m away, as on the chart.

## Not done
- No phone: frames per second, heat and memory are not measured. No CI run, nothing deployed.
- Not run in the browser: story, controls, screens, chatter, network (their files are not touched by this lane, except where the scenery is shown).
- Not run on the joined tree with integrate4.

Pictures: `WORK/surround/page-before-after.jpg`. First part real page, second part only the scenery module with a free camera, because the page cannot taxi or fly yet.

## Checks on 513cd03
- `node --check` for src, scripts, tests; 612 of 612 unit tests; `scripts/verify-assets.sh`.
- Browser (software rendering, desktop computer): browser-land; browser-outside phone and desktop (at most 30 draws and 327,000 triangles outside, 46 and 374,000 in the captain's seat); smoke parts desktop, scenery, fallback. All pass. browser-land and browser-outside phone failed at first: my new block was at the wrong place in the first, the marshaller was out of the picture in the second. Both were run again after the correction.

## Added by the main session
- 513cd03 contains two test pictures by mistake (a320-browser-smoke.png, a320-outside-desktop.png at the root): leave them out when joining, best with `git rm`.
- Pushed as one commit without them: a3cd7de = GitHub `backup/test-surround`, only for the separate test session. Delete the branch after the outside pull request (the user must do that).
- Test session on a3cd7de (10:12Z, its own report): browser-screens fails twice in both layouts at tests/browser-screens.mjs:148, draw count in the captain's seat at tier low: desktop 57 (limit 55), phone 49 (limit 45). The other 18 browser runs passed. Fix by drawing less, do NOT raise the limit. Cause and comparison with main still to come.
- Final report of the test session (10:21Z): everything else passes, nothing unstable, faults part of browser-screens passes when run apart. main df358c5: 50 / 41 draws; branch 57 / 49. All extra draws are in the environment pass (desktop 14->21, phone 12->20). Desktop: airport4, land-16, land-16-change, land-64, mover-bus, mover-pickup, sea. Phone: airport4, land-16, land-32, land-64, mover-bus, plane2, plane3, sea. Not covered: the windows part after line 148 (page-error check at line 185).

## Fewer draws from the captain's seat (6a26fa4)

Cheapest level, software rendering. "At rest" is my own measurement with the ground settled; the tests count while tiles may still fade.

| | before (513cd03) | after | limit | main |
| --- | --- | --- | --- | --- |
| desktop, browser-screens | 57 | 47 | 55 | 50 |
| phone, browser-screens | 49 | 40 | 45 | 41 |
| desktop, at rest: draws / triangles | 54 / 400,679 | 45 / 353,607 | | |
| phone, at rest: draws / triangles | 48 / 387,213 | 39 / 328,795 | | |
| outside, six views in two layouts | 23-30 / 285,000-326,000 | 18-22 / 234,000-292,000 | | |

- Joined: ground tiles (three grids are now 1, 4 or 16 instances of one 16 x 16 patch, same points), four vehicles, parked aircraft, apron, airport buildings. Aircraft, airport and apron may take a second draw when what is in sight lies in two stretches.
- Hidden when out of sight: motorway, sea, vehicles, patches of tiles, stretches of the large meshes. The sea mesh is left out when the sea horizon is nearer than the last tile (at the stand), and drawn from about 90 m up.
- Wet pass: nothing is mirrored as geometry; the wet apron reads a baked picture. Checked by pictures at night in fog and in rain.
- Pictures: 30 views (15 per layout) before/after. Captain ahead: identical. All others: at most 216 points differ, by at most 13 of 255. See draws-before-after.jpg.
- Limit kept by drawn triangles: in 4 of 4,500 random views (medium 3, high 1, low 0) some hill gets one step coarser than before.
- Tests changed: tests/surroundings and tests/traffic matched source lines that no longer exist; the traffic one now also runs the shader's own formula. tests/browser-land (motorway block) read `visible` before the picture was taken; now after. No limit was changed.

Joining onto integrate4: its environment.mjs builds parts with `part()` and moves `movers[]`; take this version and give `createRuns` what is in sight. Its list `low` takes objects with `geometry.boundingBox`: the joined meshes have none, so its outlook would not hide them (they are still cut to the picture). To get that too, let `visibleRuns` also ask `outlook.reaches` for each piece's box. `ambient.setMovers(movers)` expects separate meshes: hand it `places` instead. Not joined, not run.
- Test session on 4fb500a (6a26fa4 without history), 12:27Z: 620 unit tests and all browser tests pass, draws 47 / 40. Unstable once: browser-controls phone 1/4 and 2/4, "smaller than 44 px" at 412x780 (passed alone); see whether the version of browser-controls in main / integrate4 already covers it.
