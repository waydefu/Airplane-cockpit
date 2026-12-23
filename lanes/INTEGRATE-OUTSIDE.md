# Aircraft and real ground, joined on d7f9283

Clone lanes/integrate-outside, branch lane/integrate-outside, not pushed. d7f9283 = content of the open pull request.

| commit | lane |
| --- | --- |
| f7fe745 | aircraft (5c245e8), outside model rebuilt once |
| e270ae7 | ground (a3b9805), files taken as they are, nothing rebuilt |
| 5fbf3af | small fix after the review, see below |

Preview: lanes/preview-outside-joined.png (software rendering, not a phone).

## Decisions: aircraft

- `scripts/glb.mjs` and the packing of size; `scripts/aircraft/glb.mjs` is gone. Coordinate step stays 0.8 mm.
- The side stay of the main gear passes through the leg in mid-travel and stands 4 to 5 cm out of the wing top when the gear is up. No hinge cures it. Nothing on the page writes `state.airframe`, so nobody sees it yet. Solve it before flight is connected.
- The lock stay folds away from the leg; tests/aircraft-stays.test.mjs keeps it so.

## Decisions: ground, per file

- **src/code.mjs**: both lists. cockpit = size and screens names plus `stand-logic region-logic ground-height-logic land*`; outside = the aircraft's four new names.
- **src/download-logic.mjs**: `PRIORITY.hills` (3) for the coarsest ground is after `open` (1) and `asked` (2): cockpit, then an aircraft somebody asked for, then hills, then scenery with the finer ground. All of it through download.mjs.
- **src/store.mjs**: both sides untouched by the ground, no conflict. Ground files are stored without their checksum in the name ("taiwan/base.land").
- **tests/browser-network.mjs**: `cockpit.surface.bin.gz` (size) and without `pano-*` (ground); the outside total stays at 3 to 4.x MB and `asked>4.1e6` of size, with the short wait of the ground lane for the last bytes.
- **Sizes**: first visit measured 22.6 MB (cockpit 10.6, pictures of the airport 7.1, ground 3.3, program and three.js 1.2, sounds 0.3), outside 5.4 MB more. The page, MANUAL and ROADMAP say 23 and 5. README names no size. The test server does not compress, a real host sends a little less.
- **scripts/verify-assets.sh, NOTICE, LICENSE-REVIEW**: both; a new chapter "2026-12-23 真實地面與市區圖，待人工複核".
- **docs/REFERENCES**: the chapter 松山周圍的真實地面 has NO number on purpose: 11 belongs to the gestures of controls. Give it 12 after the join.
- **index.html, MANUAL**: the hint in 場景 and the table of what is real now name rivers and coast.
- **tests/environment.test.mjs**: the lane's limits: 9.5 MB download without `pano-*` (was 10 MB with them), 45 MB of graphics memory without them as before.
- `horizon` is called 遠山與地形 now and `city` 市區 is new. Search for 遠山與市區 after every join.
- `src/airport-logic.mjs` (moving) and `src/stand-logic.mjs` (ground) compute the same stands; tests/land.test.mjs compares them now that both are there. When the aircraft moves, only the function `place` handed to createLand() changes.

## After the review of e270ae7

One small commit more, "Let the ground be tried again when it never started"; it changes no large file.

- **Fixed: retry of the ground.** When the worker did not start, land.start() had its list of files but not its patterns, and "重試" asked only for files: it waited for ever. Now `land.started` says whether start() finished; until then "重試" calls start() again. A new start() drops the files of the earlier one, and an earlier one that still waits ends silently. tests/browser-land.mjs: `noWorker("refused")` and `noWorker("slow")`. The refused worker hangs with the old code and passes with the new one; the reviewer's script on the whole page (fault.mjs worker) now recovers in 9 s instead of never. All of browser-land, 551 unit tests and verify-assets pass; the other browser tests were not repeated after this commit.
- **Left as it is: the old hill pictures (pano-*, 1.9 MB) in the store of a returning visitor.** They are still the pictures shown when the ground fails. The list RETIRED of store.mjs would delete them each time any file is opened, also on a visit that needs them.
- **Left for the owner: AGENTS.md.** True, its list does not name the new modules. It holds the rules for agents, so an agent does not change it on its own. Proposed words, after "environment.mjs 負責窗外場景": "land*.mjs、region-logic.mjs、stand-logic.mjs、ground-height-logic.mjs 負責松山周圍的真實地面；aircraft*.mjs 負責機外飛機與活動件". README and ARCHITECTURE name them all.
- **Left on purpose: the chapter without a number in REFERENCES**: 12 after the join with controls, see above.
- Joining with lean: environment.mjs `againLand()` and land.mjs `start()` are the lines changed here.

## Later lanes: trial merges (git merge-tree, nothing written)

Start from lanes/integrate3 (d917f4f = controls + keep + lean on d7f9283), not from the single lanes. Conflicts with it: README, ARCHITECTURE, REFERENCES, WORKLOG, app.mjs, download.mjs, environment.mjs, browser-screens.mjs.

### controls (in integrate3)
- README: the words of controls on operating the cockpit AND the ground's line on 窗外場景.
- REFERENCES: 11 gestures, ground gets 12.
- browser-screens.mjs, import line: the longer one (`deckPoint`, `tapTwice`).
- No model, motion angle or number of positions changed here: no cockpit rebuild.

### keep (in integrate3)
- app.mjs, end of the file: the conflict is d7f9283's `makeRoom()` against the moved start code of keep. Take integrate3's side, it has makeRoom elsewhere; check that opening on a tablet still makes room.
- ARCHITECTURE: two chapters at the same place, keep both.
- keep saves no scenery and no `state.airframe`. When flight writes `airframe`, state-save.test.mjs wants a rule for it.

### lean (in integrate3): the one that needs thought
- **environment.mjs, name `place`**: the ground lane renamed the helper `place(object, order, name)` to `put`, because `place` is the word of createLand(). The lamps line of lean still calls `place(`: it must be `put(`, else the airport fails to build ("place is not defined", shown as a failed 機場).
- **environment.mjs, setTier**: `land?.setTier(id)` and lean's `setAnisotropy(renderer,t,a)`.
- **environment.mjs, end**: keep both `get ground()` and `drawn()`.
- **environment.mjs, top**: keep `paved, horizonPictures, cityPicture, land` and lean's `low, ambient, present`.
- **environment.mjs, update()** merges without a conflict, but look: `land.update()` must run every frame, also when no window is in the picture, or tiles stop arriving at the graphics card and 遠山與地形 never ends. Its result sets `pending`; draw for it only when `outlook.open`, but do not lose it: keep `pending` until a window is in view. The waves of sea and river move with `uTime`; lean's `ambient.differs()` knows nothing of them. From the stand no water is worth a redraw; once the aircraft flies, ambient has to know.
- **environment.mjs, lists of parts**: lean's `low` and `shapesOnGpu()` take only parts made inside buildObjects(). The meshes of land.mjs rewrite `aTile`/`aFade` every now and then: never hand them to shapesOnGpu().
- **download.mjs, openFile()**: `const name=known||storedAs(href)`. If fetchKept() or picture-levels opens a ground file, hand over the same `name`.
- **land-store.mjs** (no conflict): startWorker() fetches the picture decoder with `fetchBytes`. lean rebuilds the whole view after a lost graphics context, also without network; then the decoder has to come from the cache of the browser. Not tried. `fetchKept` with its checksum (it is in code.mjs) makes it certain, as lean's materials.mjs does. The list index.json comes from readList(), which lean keeps; the .land files come from the store.
- **land.mjs, lost context**: the ground restores itself; lean instead disposes the view and builds a new one. Both listen to `webglcontextrestored`. Check that the old ground is disposed first, and that the ground returns without network.
- **pictures**: `city-*` are new ones of the scenery. lean lists by place which large pictures may go; the ground's own 22 MB of graphics memory stay in both places on purpose.
- lean/work/closed.mjs, lean/fix/shell.mjs and browser-lean counted draws without the ground: up to 4 more draws and about 50,000 triangles more in cockpit and outside views here.
- lean changed src/aircraft.mjs, ground.mjs and ground-people.mjs; aircraft.mjs merges without a conflict, but aircraft-gear.mjs and aircraft-fit.mjs are new: nobody may read vertices after shapesOnGpu(). Run browser-outside and browser-lean.

### phone (1cb1a82)
- Conflicts: MANUAL, app.mjs, ui.mjs, styles.css: none comes from aircraft or ground, all are named in INTEGRATE2.md.
- index.html merges; sizes stay 23 and 5. tests/browser-network.mjs merges.
- 遠山與地形、市區 make the status line longer than 遠山與市區: look at it at 360 px.

### sound (3beaaa3)
- Conflicts: browser-smoke.yml, ROADMAP, index.html, verify-assets.sh, app.mjs.
- index.html: links of BOTH notices (ground data, sound sources). The ground's link and the paragraph with the official attribution must stay: without it the data may not be used.
- verify-assets.sh: sound's NOTICE hash and its new archive; keep our lines for aircraft, ground and scenery.
- ROADMAP: sound also calls itself M5h. It needs a free number, M5h is the real times and M5i the ground.
- app.mjs, placeChanged(): `makeRoom()` and `audio?.setPlace(next,viewer?.eye)`.
- More recordings: measure the first visit again. 22.6 MB leave 0.4 MB before "23" is wrong.
- Still waits for the owner's ear, keep it an own commit.

## Browser runs

Folder lanes/tmp-outside: `sync.sh` copies the clone to site/ (port 8871), `jobs.sh` works off jobs/ under browser.lock, results in j-*.log. measure.mjs counts the bytes of a first visit, slow2.mjs the order on 120 KB/s.

- Measured on 120 KB/s, phone layout, software rendering: cockpit open after 49 s; the aircraft, asked for at that moment, shown 39 s later; the coarsest ground came right after it, then the rest.
- `python3 -m http.server` knows no ranges: the page then has to fetch the whole model before it opens (104 s). Measure slow lines with tests/net-server.mjs.
- Passed on the joined state: browser-land, browser-outside (both layouts), browser-screens phone, smoke scenery, mobile and landscape, all 16 network cases. 551 unit tests.
- Ground adds up to 4 draws and about 50,000 triangles to a view (browser-outside, before and after).
