# After wave C (2026-12-23)
Clone `WORK/lanes/takeoff-c`. Not pushed. Everything of the take-off that is not in main yet stands here, in one line:

| Branch or tag | Tip | What |
|---|---|---|
| (base) | fbb9622 | integrate4 |
| tag `t9-base` | 4b48a84 | the ten commits of the take-off base, BASE.md section 1 |
| `lane/release1` | 9c358f2 | + one commit: P9a, time on the page. **Release 1**, see RELEASE1.md |
| `lane/takeoff-c` | d012222 | + one commit: P6a and the drawing of P7a, only with `?depart`. **The next wave starts here** |

`lanes/t-page` and `lanes/t-view` are older and complete in here. Moving on: `git rebase --onto <new integrate4 or main> fbb9622 <branch>`, never merge. `lane/release1` is an ancestor of `lane/takeoff-c`: move release1 first, then `git rebase --onto lane/release1 9c358f2 lane/takeoff-c`.

## 1. What changed against the two lanes
All ten findings of the review of P9a and all six of P6a/P7a were checked again; only the counts of draws were taken over from the reviewer. All were real, none was rejected.

| Finding | Now |
|---|---|
| Resumed flight: time buttons did nothing while the cockpit loads | they end the hold; until then the line says 「駕駛艙準備好後才繼續」 |
| 「等的事完成了」 although a loader waits for power | `heldUp(s, id)` in `procedures-logic.mjs`; the page says what is missing, else 「等待結束」 |
| Fast time not shown while a control is selected | the speed button stays above the bar; styles only |
| Invisible choice of speeds took the first "back" | closed as soon as its line is covered |
| Double tap on ×1 chose ×16 | the choice wakes up after 350 ms; the keyboard does not wait |
| Useful sentence overwritten at the end of a wait; warning not named; flashing line for doors | rules in `time-view-logic.mjs` |
| Tablet page 離場 | 「後推與滑行未實作。計畫值示意，非性能計算」 |
| Promises without a unit test | `tests/time-control.test.mjs` (the real module with a fake page) and `tests/sounds.test.mjs` are new; each promise was taken out once to see the test fail |
| Three pictures committed by accident | in no commit of the two branches |
| Sun pulsed in the climb | two limits and 2 s of rest: 11 fades instead of 36 in a whole departure, one in the climb; test over the whole way |
| Seven more modules for every visitor | the three of the pavement come only with the switch. Left for all: `viewer-pose`, `pose-logic`, `sun-turn-logic`, `depart-switch-logic`, 12.5 KB, 5.4 KB compressed. The viewer always goes through them |
| Pavement 53,712 bytes, plan 40 KB | kept: the pieces keep lines from vanishing. Test with a new limit of 56 KB |
| `outlook.eye` stayed when only the head moved | fixed, test |
| Counts were incomplete | highest seen by the reviewer with the trial airport: 60 draws, 356,269 triangles (on the runway, 22:00, rain). Not counted again here |

**One clock.** `depart.mjs` had a runner of its own. Now it hands its steps to the one of `time-control.mjs`. So `?depart` has the line about time, 「等到完成」 and the limits; its own speed button is gone, `&speed=` still works.

## 2. Interfaces
```
time-control.mjs   createTimeControl({getState, isSpeaking, isOutside, onPassed({changed, said}), onChange, onSize})
  .carry({system(s, dt), motion(s, dt), pose(s, out), needsFrames(s), isMoving(s)}) → {time, pause(why), resume(why), choose(factor)}
  .moving          the runner for createViewer({runner}), or null while nothing moves the aircraft
  .jumped()        after another state; brings a flight under way back to the stand unless carry() was called
  .update(wanted) .tick(now) .hold(on) .stopWaiting() .factor .isOpen .close()
procedures-logic   runningProcedures(s): [{id, text, left, share}]     heldUp(s, id): "" or why it waits for the user
time-view-logic    timeView(time, running, {wanted, known, held})     comes(view, isThere, ms)     newsText(report, before, time, {missing, recent})
sounds.mjs         passed(state, speed)     tick(seconds, isQuiet, inHurry)
viewer-pose.mjs    createViewerPose({far, canvas, getState, runner}): camera (draws the scenery), ship (null without a runner), outlook,
                   step(stamp) first in each picture, look(inside), moving, sunMoves(), sunGap(), lightInside(light)
viewer.mjs         createViewer({…, runner, pavement})     environment.mjs   createEnvironment({…, ship, paving})
depart.mjs         createDepart({time, getState, replaceState, getWeather, notify, holder}) → {pavement}
depart-script-logic   aircraftAt(place), createFollower(), readyAircraft(), systemStep(s, dt, user): for tests as well
```
- While pictures carry the time, the page beside them hears of it every 250 ms; texts, warnings and a stop come at once. Do not add a second rule for that.
- **Parked heading**: `PARKED_TURN` in `scene-frame-logic.mjs` is the only number. Without the switch displays and windows both say 155, with it both say stand 88. Within 0.22 degrees: the scene lays the runway along 92, the data say 92.22.
- The screen stays awake while `runningProcedures()` is not empty, so also during the alignment.

## 3. What the next wave has to do
**P9b, buttons of the departure**
1. `carry()` with `advance` + `advanceDeparture` and the pose, as `depart.mjs` does, but without `createFollower()`; `if (timeStops(s)) pause("ended")`, `resume("ended")` after 再起飛一次 or 回到停機位.
2. In `change()`: ask `heldText(s, id)` before every control and `standRefusal(s)` before every vehicle, cable or door. If there is text, show it and change nothing.
3. Call `tugPlan(OUR_STAND)` once while loading: about 60 ms, else in the press of 「開始後推」.
4. After a reload `stoppedByUser` is true: show 「繼續後推」 or 「繼續滑行」. `jumped()` no longer brings the aircraft back then, because `carry()` was called: that has to be right in the same commit. `keeper` gets no storage with `DEPART` in `app.mjs`; that goes.
5. A wait can now end because the departure asks for something. `heldUp()` only knows the ground services: add `openNeeds(s)[0]`.
6. `app.mjs` has 395 of 400 lines. The bar needs its own module.
7. Tablet page 離場: the note about 未實作.

**P6b, aircraft and outside views**
1. Two groups: `ownShip` with `craft.ship.toScene`, `atStand` with the parked pose. `ground-lines` ignores its matrix today.
2. Today `viewer.mjs` refuses outside views when there is a runner. Remove it with this.
3. One `parkedAirframe()`: the outside lane has a second one in `aircraft-moves-logic.mjs`.
4. `s.groundSpoilers` is only a request; draw `s.spoilers`.
5. Known: the side strut of the main gear goes through the leg while it moves, and stands 4 to 5 cm out of the wing (work log, 23 December). To be solved before the gear moves in a picture.
6. The mirror on the wings and the open light follow the ship, the picture of the apron follows the stand.

**P7b, the airport around stand 88** (together with the switch-over, in one pull request)
1. When `STAND` is stand 88, `PARKED_TURN` becomes 0 by itself: remove it, its use in `flightData()` and the sentence in ARCHITECTURE. Tests: 155 becomes 187.22 in `airframe.test.mjs` and 187.25 in `displays.test.mjs`. `bakedGroundFits()` then shows the baked ground again by itself.
2. Until then an invented terminal stands on taxiway W, about 500 to 800 m along the way. It is in the way in every picture of the taxi with today's data.
3. The baked ground smears from about 60 m away and covers W with a paler colour (seen at 95 m of the push-back, trial data). Make `BAKED_GROUND.radius` smaller or let it fade.
4. Far buildings are drawn as seen from the stand and do not shift.
5. The pavement then belongs to everybody: move its three modules from `depart` to `cockpit` in `code.mjs`, and drop the option `paving`.
6. There is only a plain field outside the airport, without lights at night.

**P8, tractor, crew, sound**
1. `tugPlan(stand)` gives both poses; the crew's 「請放開停留煞車」 only after `brakeUntil`.
2. `audio.setSpeed()` now drives the APU schedule of the sound lane (`apuLater`, `apuSpeedSettles`). New sounds with a length of their own need the same: divide by the speed, plan again when it changes.
3. Voices always take real time: `isSpeaking()` holds ×1. A queue of calls has to count as speaking until it is empty.
4. Vehicles seen from outside: at most ×4, their pace is measured in `ground-shown-logic.mjs`. The tractor can use the runner's pose instead.
5. Service vehicles are left out with the switch, because their roads cross the way.

**Open for whoever comes by**
- The developer panel covers a 72 px strip of the windscreen on a phone on its side (`&panel=0` hides it).
- The aircraft's own lights reach the pavement and the field only, not buildings.
- Fading vehicles at ×8 and ×16 is not made.

## 4. Checks
- `lane/release1`: see RELEASE1.md.
- `lane/takeoff-c`: `node --check`; 856 unit tests pass, none skipped; asset hashes. Browser on the tip: `browser-depart` upright. Just before the last rebase: `browser-depart` on its side, `browser-time` wait and leave, smoke scenery and landscape, lean, outside and instrument windows, upright. All passed.
- Without the switch, both branches side by side at 640x360: same draws and triangles in five views (captain 54 draws, 352,283 triangles at night in rain; 49 and 351,571 on a clear day). The picture of the captain on a clear day was equal byte for byte; the overhead panel was not, but two loads of the same branch differ there as well, by more.
- With the switch, seen in a browser: one clock through push-back (「引擎啟動中，暫時 ×1」), taxi at ×4, climb and a reset. 71 pictures in 6 s of a turn, one display in each, 40 draws.
- Not run on this branch: story, controls, keep, touch, hands, chatter, sound. No real phone; no statement about its frame rate.

## Added 23 December, 13:50 UTC
- adb210e: the far hills were left out about 1 km from the stand (three.js looked for the strips at the stand, the shader draws them at the eye). Seen by the owner in the first film at 13 to 15 s. browser-depart now counts the strips at six places; it fails on the old code at "hold".
- New film `first-move.mp4` (61.5 s, 30 pictures/s, taxi x16), scripts in `film2/`. The old one is `first-move-0955.mp4`.
- Still to do: the direct sun on the flight deck goes to 40 % in every turn (31 -> 17 of 255 on the left side panel) and through the whole rotation. In fast time it flickers. Next wave: renew the shadow more often instead of dimming, or dim much less, and measure on the phone.
