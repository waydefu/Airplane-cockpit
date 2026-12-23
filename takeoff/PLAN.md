# From the last cockpit step into the climb: making time and movement visible (2026-12-23, corrected after criticism)
Design only. Base: `WORK/lanes/integrate2` ("I2"), then the lanes phone, keep, aircraft, lean, terrain joined to it (sound when the owner has listened). The pure rules of the movement exist and pass (34 tests) but are **not connected** to any picture.
**Corrected after wave A (2026-12-23)**: marked [A], where the code decided otherwise. Exact functions: `WORK/takeoff/WAVE-A.md`.
**Corrected after wave B (2026-12-23)**: marked [B]. Exact functions: `WORK/takeoff/WAVE-B.md`.
Marks: **[C]** computed in node, **[D]** decision of this plan, **[?]** not known. No phone was measured and nothing ran in a browser: every statement about 60 pictures/s is a target. Scripts: `WORK/takeoff/calc` and `WORK/takeoff/fix`. On-screen words are Traditional Chinese, in one table per module.

## 0. Computed results
| What | Result [C] |
|---|---|
| Stand 88 | main wheels u 1392.9, v 263.0, 182.2° true (u along runway 10 from its threshold, v to the south) |
| Push-back | 128.6 m, turns 90°, nose wheel ≤25.1°, ends u 1455.0 v 184.5 at 271.8°; 111.5 s at ≤1.2 m/s |
| Way to the holding point | 1512 m, nose wheel ≤24.1° (limit 75°); stops u 266.3 v 134.6, 301.7°, 2 to 4.5 m before the marking |
| Line-up | 432 m, ends u 117.4, v 0.006 m, 92.2°. Taxi and line-up together turn 450° |
| Taxi with own engines: 8 m/s straight, 4 in turns, .3/.4 m/s², .4 sideways | to hold 275 s, line-up 113 s, ≤6.6°/s |
| Engines | 53.5 s each, 107 s for both: just fits in the push-back. Breaking away at 64 t needs 25 kN (示意), idle gives 15: N1 33–37 % |
| Take-off 64 t, CONF 1 | V 135/138/144; lift-off 1345 m at 149 kt, 35 ft at 1668 m; pitch ≤15.4°, load ≤1.19; 3,000 ft at u 9,315 m after 133 s, 202 kt |
| Take-off 72 / 77 / 79 t | lift-off 1716 / 1541 / 1623 m, 35 ft at 2085 / 1890 / 1978 m; runway 2605 m |
| Rejected 1 kt below V1 | stops at u 1985 (64 t), 2422 (72), 2431 (79), 2563 (79 wet): 42 to 620 m left |
| Engine 2 cut 3 kt after V1 | 64 t: 35 ft at 1737 m, 3,000 ft after 235 s. 79 t: 2291 m, 337 s. Clears the ground below in all cases |
| Same end | clock of 1.2 (time owed is real time, eased factor): ×1, 4, 16, mixed, 60 Hz and ragged pictures give the **same SHA-256 of the state**; `fix/clock.mjs` |
| Warning inside a picture | old `passFrame` still runs up to 4 s of fast time after it, the clock of 1.2 at most .24 s at ×1 |
| Evenness | mixed between two steps with the time stamp of the picture: exactly even. With `performance.now()` read 0 to 4 ms late: .95 to 1.54 m instead of 1.25 at 75 m/s |
| 32-bit numbers | static vertices, point 5 m away: .5 mm at 3 km, 1.8 at 9 km, 4.1 at 28 km (.7 px); relative to blocks of 1 km <.1 mm |
| Whole departure | ×1: 915 s without the user's own steps; [B] simulated with a scripted user 957 s at ×1, 494 s at the fastest allowed, same end. [B] The way to the runway burns 104 to 137 kg, waiting 10 kg a minute |
| Baked airport against the real route (`fix/near.mjs`) | runway lamps already lie on the real runway (u −3 to 2608, v ±31.5). Nothing within 48 m of the parked aircraft and 100 m of the push-back. Its **terminal and parked aircraft stand on the real taxiway W from way 500 to 800 m** (u 1260 to 1020, v 385 to 445) |
| Baked traffic | the north road crosses the aircraft at way 20–70 m and 330–385 m, the south road at 490–535 m. **Out of date (2026-12-23): neither road is in the real layout; both go with the rebuild. The push-back crosses no road, see `tug/T1.md` and `plan2016/PLAN2016.md`** |
| State at 3,000 ft today | [B] solved: EGT rises with N1 above idle (示意) |

## 1. One clock, one state
**1.1 Owner.** `runner.mjs` (one per page) owns the only clock; nobody else calls `advance`, `advanceMotion` or `advanceDeparture`. Exactly one of two callers lets time pass: `runner.frame(stamp)`, first thing in the viewer's loop, **with the time stamp of the animation frame**, while `needsFrames(s)`; `runner.tick(now)`, the 250 ms interval of app.mjs, while not. The other call only notes its time. `needsFrames` = the aircraft moves or may start to within a stage (speed > 0, take-off not `stopped`/`ended`, moving stage not halted). No frames while it is true (hidden page, lost picture): time stands still. [A] A second question `isMoving(s)` = the aircraft really has speed now; only it eases the clock (1.2). After `resume()` and `jumped()` the first call only notes its time, so nothing from before is made up; a parked aircraft must therefore not be paused when the page is hidden.
**1.2 Clock.** `clock-logic.mjs`: `{ticks, owed, speed, goal, paused}`. `owed` is **real** time; each tick costs `.01 / speed`. So a factor that changes inside a step holds from the next tick on, a warning really stops the fast time, and `waitFor` ends exactly at its step. While the aircraft **really has speed** ([A] not already while `needsFrames` is true, or a push-back after a ×16 coupling begins with 15 s in the first 3) `speed` runs to `goal` by a doubling in .7 s ([C] 7 changes in the taxi, 275 s become 104; whether .7 s looks smooth is to be judged on the phone [?]); a warning, a stop by the user (the choice ×1) and every change while standing hold at once; [A] a limit that comes while it moves, also a radio limit of 1, is eased (×4 to ×1 in 1.4 s). Longest picture .25 s; `tick()` on the stand passes `longest` 120 s, at ×1, after a throttled page (as today). `skip()` stays for tests only. `share = (ticks % 2 + owed·speed/.01) / 2`.
**1.3 Order in one picture.** limits → clock (movement before systems within a tick; system step: `advance(s, .25)` → `advanceDeparture` → alerts) → `state.airframe` → report to app once per picture → `poseBetween(before, now, share)` → cameras → displays (at most one upload) → light, shadows → draw. `change()` with its clone stays for presses only; steps change the state in place. `runner.jumped()` after reset, `returnToStand`, `takeoffAgain` and a restored save: copies the pose into `before`, resets smoothing, shadow and calls, so no picture is mixed between two places.
**1.4 After the end.** `stopped` (rejected): **only the movement stops.** The clock goes on by `tick()`; engines, APU, doors, lamps work; nothing is drawn unless something changes. `ended` (3,000 ft or in cloud): everything stands still; every control except look, views, cockpit light and display pages then answers 「示範已結束，畫面停住」 and does not move, so no switch contradicts the picture.
**1.5 Speeds.** `FACTORS` = 1, 2, 4, 8, 16. The user's choice is `time.chosen`; the clock gets the smallest of it and all limits. Parked rows come from `time-logic.mjs`, moving rows from `movingLimits(s)` of the departure package, which sees the route ahead. [B] The page asks only `timeLimits(s, {voice, running})`. Whenever the aircraft just stands, also stopped on its way or held on the runway, the parked rows hold; so an alignment there may run at ×16:
| Moment | Most |
|---|---|
| Alignment, APU start, warm-up, refuelling, clearing the stand, coupling, tractor leaving | 16 |
| Radio exchange, voice of the crew, user's own steps with nothing running | 1 |
| Push-back while an engine is or has to be started / both running | 1 / 2 |
| Taxi straight / nose wheel beyond .07 rad now, within 4 s ahead or 2 s behind | 4 / 2 |
| Last 110 m before the holding point (eased, ×1 is reached before the last 60), holding, line-up, roll until 1,500 ft | 1 |
| 1,500 to 3,000 ft | 4 |
| New alert (1.6), stop by the user | 1, and `chosen` becomes 1 |
Voices, clicks, camera, lamps and radio pauses use real time. At ×8 and ×16 people and vehicles do not race: they fade out and stand in their end place.
**1.6 Alerts.** The state has no master warning or caution today; MASTER WARN lights only in the lamp test. New `alerts-logic.mjs`: `alertsOf(s)` → ids, one table with text: start fault of engine 1, 2 (`engines[].fault`); wing fuel pump FAULT; running engine with both pumps of its side off; engine stopped while the aircraft moves; APU stopped by loss of power; AC lost with an engine running; aircraft halted by `stopReason`; take-off rejected. `newAlerts(seen, ids)`: only an id that **appears** resets the speed. One that stays does not hold the clock at ×1. The same table is to feed MASTER CAUTION later; until then no lamp is claimed.
**1.7 「等到完成」.** `waitFor(id)`: factor 16 until this process is gone, then the old choice. Ends early on a new alert, a press in the cockpit or a hidden page; never crosses a point where the user has something to do: a procedure that waits for the user must not be in the list, that is what ends the waiting. [A] keep's list has gaps of .25 to 5 s inside one service (fuelling, clearance, stairs, catering); they must be closed first, or 「等到完成」 ends too early. The list is `runningProcedures(s)` of keep's `procedures-logic.mjs`, extended to `[{id, text, left, share}]` ([A] by P9a after keep is joined; P1 only takes the list; [B] written and tested in the trial join, see WAVE-B.md section 5) and used by the wake lock, the start screen and the time control alike: no second list.
**1.8 `state.airframe`** (shape of the aircraft lane). Written only by `airframe-logic.mjs`; never saved.
| Field | Rule from `state.motion` m |
|---|---|
| gear | m.gear for all three |
| compression | in the air: main 1 − height/.4, nose 1 − (pitch/.02 + height/.4), clamped; on the ground 1, nose −.15 while speeding up (示意); [A] no strut moves faster than 2.5 of its travel per second |
| wheelSpeed | m/s: −groundSpeed in `pushback`, + in taxi and roll; after lift-off to 0 in 5 s (示意) |
| noseWheel | **degrees** (motion has radians); 0 above 40 m/s and in the air |
| elevator, rudder | clamp(4 × pitch rate °/s, −17, 30) from `rotate` on; rudder 10° towards the running engine after an engine loss above 80 kt, [A] at 20°/s (示意) |
| stabiliser, aileron, reverser | 0: 「未模擬」; the stop is computed without reverse thrust, so it must not open |
Spoilers stay in `s.spoilers` with **one owner**, `flight-controls-logic.mjs` (section 4).
**1.9 Real times.** `s.inertial = [newInertial() ×3]` beside the selectors `s.ir`; selecting calls `turnInertialKnob(unit, knob, 25.07)`, `sim.step` calls `stepInertial(unit, dt, {powered: hasAc || hasDc, moving})`. `inertialValid()` returns an **object**; the readers become four booleans: `irAir` (3 s), `irAttitude` (30 s), `irHeading` (300 s), `irNavigates` (331 s). PFD: speed, altitude, V/S ← air; ATT ← attitude; HDG ← heading. ND: rose ← heading, GS ← navigation. [B] The time comes from `apu-cycle-logic` and `inertial-cycle-logic`; START to AVAIL with a shut flap is 66 s, and after bleed use the APU cools down for 120 s. The three switch over one by one; `syncInputs` and `irFor` (comparison of the two sides) hold all four. In ATT the heading stays flagged as today. `s.apu` = `newApu()`: 46 s plus flap; the ISIS already takes its 90 s in I2.
Save: `s.motion`, `s.departure`, `s.inertial`, `s.apu`; not clock, airframe, pose. FCU targets never enter the motion (test exists).

## 2. Instruments while moving
`flightData(s, out)` returns one reused object `{ias, tas, gs, ralt, alt, vs, pitch, roll, headingMag, trackMag, accel, onGround, wind, plan, modes}` in kt, ft, ft/min, degrees; `alt = 13 ft + height`, magnetic = `headingTrue(m)` + 5. Displays, sound, tablets and texts read only this, never `s.motion`; `s.scene.headingDeg/elevationFt` disappear as a second source.
| Instrument | Shows | Label or gap |
|---|---|---|
| PFD speed | 30 below 30 kt, then the tape; [B] target V2 while SRS, none in the climb (「FCU 速度目標，示範不採用」), else the FCU; trend arrow; V1, VR, V2 from `plannedTakeoff(s).plan` before the roll, `m.plan` after | 「V 速度為示意，不是性能計算」 |
| PFD attitude, altitude, V/S, heading | real motion; radio altitude below 2,500 ft from `height` | 「氣壓設定未實作」 |
| FMA (PFD top) | table below | 「示範程式的模式，不是認證的自動飛行系統」 |
| ND | rose turns; GS, TAS, wind 4 kt from the runway heading | 「FMS 地圖未實作」 |
| E/WD | N1, N2, FF, EGT from the state; limit `FLX`/`TOGA` of the plan (示意); T.O memo: only lines the state knows; `T.O INHIBIT` | – |
| SD | WHEEL when taxiing, ENG in the take-off | brake temperature `XX` |
| ISIS, clock, tablets | same data; clock time follows the runner, time of day does **not** move; page 離場: planned speeds and weight | 「計畫值，示意」 |
EGT above idle is a rule of `engine-logic.mjs` (`advanceTemperatures`: by N1, 520 °C at idle to 850 at N1 84, 示意); the display only shows it.
| From | 1 | 2 | 3 | 5 |
|---|---|---|---|---|
| roll begins | `MAN FLX` (temperature unknown: amber `XX`) or `MAN TOGA` | `SRS` | `RWY` | text of `s.fd` as today, `A/THR` blue |
| 30 ft | same | `SRS` | `RWY TRK` | same |
| ≥100 ft **and** 5 s after lift-off ([A] needs `motion.liftOff`, the value of `motion.seconds` at lift-off, which P3 has to write; without it AP 1 is never named) | same | same | same | `AP1` added |
| 1,500 ft ([A] with one engine: stays `MAN TOGA`, `A/THR` blue, because the program keeps full thrust) | `THR CLB` | `OP CLB` | same | `A/THR` white |
| rejected | blank | blank | blank | `s.fd` only |
A mode is shown only while the motion really does it. The flight directors are shown **only if `s.fd` is on**: the guide gets the step 「打開 FD 1、FD 2」. AP 1 lights with the mode; touching it says 「示範程式模擬自動駕駛，不能解除」.
Repaints: PFD ≤15/s, ND ≤10, E/WD and ISIS ≤5, others ≤2, one upload per picture, stalest first; inputs rounded (.5 kt, 10 ft, .25°).

## 3. Place, camera, precision
**Scene [D, changed].** The scene keeps its origin and `STAND` (heading 150, along 60, right 300). All baked parts, the land, its runway, the runway lamps, sky and sun stay right among themselves. **The aircraft gets a pose, also when parked**: `parkedAt(OUR_STAND)` puts it at x 15.29, z 45.37, turned 32.0°. So the 37 m and 32° vanish without a rebuild, and the pose is tested from the first picture, not only after the push-back. `scene-frame-logic.mjs`, with a = u − 1362.5, b = v − 300, h0 = 58°:
`x = −(a·cos h0 + b·sin h0)`, `z = a·sin h0 − b·cos h0`; aircraft → scene: move (−15.34, 4, 0) · turn z by −pitch · turn y by −(heading − h0) · move (x, height − 4, z). [C] all corners of `OUTLINE` agree with `pointOf()`; the nose-up eye rises 3.8 m.
Three frames, nothing else: **scene**, **ship** (moves), **stand** (fixed at 88: crew, vehicles, cones, cables, apron picture).
**Cameras.** `camera` (cockpit) and `outsideCamera` stay as they are: ship frame inside, follow frame outside; look, hands, orbit and `views.mjs` do not change. New third camera `worldCamera` draws the outside: every picture its **position and quaternion** are set to pose × `outsideCamera`, projection copied, then `updateMatrixWorld()`. No matrix is written directly, because three.js and four places of ours rebuild matrices from position and quaternion. Who gets which:
| Reader | Camera or frame |
|---|---|
| `renderer.render` and `compile` of environment and outside stage; `environment.update` (city fade, `PAVED_TO`, `uPix`); `land.mjs`; `cameraPosition` in shaders | `worldCamera` |
| raycast of `outside.pick`; `nameOfFixed`, `pickGround` | ray from `worldCamera`, hit moved into ship or stand frame |
| `clampOutside`, `clampTarget`, OrbitControls | `outsideCamera`; hull in the ship frame (exact heading, not the smoothed one), vehicles in the stand frame, floor by the scene |
| `lookOut` | inside `outsideCamera` in the ship frame; outside `worldCamera` in the scene |
| picking of controls, glass, sun map | `camera`, unchanged |
**Outlook.** Its window panes are in the ship frame, questions come in scene points. `look(m, eye, pixels, inside, sceneToShip)` keeps the matrix; `sees()` and `reaches()` move the point, or the eight corners of the box, into the ship frame first (a tilted cylinder counts as a sphere, so it only errs by yes). `outlook.eye` for distances is the scene position. `ground.mjs` asks through a small adapter stand → scene. "Nothing moved" compares both matrices.
**Follow frame outside:** position and heading of the aircraft, heading smoothed over 1.5 s, no pitch, no roll. Extra view 「停機坪旁」 stands on the ground. 「減少動態」: no smoothing, cuts instead of flights. The user's view is never turned or zoomed by itself. No nodding and no concrete joints in this work (later, only after the phone measurement).
**Light.** Sun direction for cockpit, displays and sun map = scene direction turned into the ship frame, already when parked. While turning (>.3°/s on the screen) today's .2° and 150 ms would let light patches jump and make single pictures heavy. [D] The direct sun in the cockpit fades to 40 % in .7 s, the map is redrawn at most every 250 ms, then it fades back. **Measure first** on the phone: cost of one map redraw, and a redraw in every picture as the alternative.
**Rain on the glass.** The drops (`panes.position`, `PANE_VS`) are cockpit coordinates drawn in the scene: `PANE_VS` gets `uShip`, else they stay behind at the stand. Streaks and splashes: streaks follow the camera already, splashes get its x, z.
**Precision.** No floating origin: airport parts lie within 1.4 km of the origin, land is relative to its anchor. Later cruise: everything beyond 16 km in blocks ≤1 km.

## 4. Departure, crew, tractor, sound
| Stage | s | Seen | Heard | Text |
|---|---:|---|---|---|
| parked → button | – | as today | – | 停在 88 號停機位 |
| clearing | 20.5 | cable off, vehicles leave, doors shut | vehicles | 地勤撤離車輛、拔除電源線 |
| askPushback | 10 | – | radio | 等待許可後推 |
| coupling | 134 | tractor drives up (31), bar on, chocks and cones away, person with headset | 「準備後推，請放開停留煞車」 | 推機車接上鼻輪，移開輪擋 |
| pushback | 111.5 | program releases the parking brake (handle moves), beacon; user starts engines 2 and 1 | tow jerk, tyres, starter | 後推中，可以啟動引擎 |
| pushed | 5 + needs | tractor still holds. Needs: both engines, **parking brake set by the user** | 「後推完成，請設定停留煞車」 | 後推完成：請設定停留煞車 |
| uncoupling | 83 | bar off, tractor and person leave, wave with the pin | 「推機車已脫離，看左邊的手勢」 | 推機車脫離 |
| afterStart | user | – | – | 準備滑行：還有 N 項 |
| askTaxi | 10 | – | radio | 等待滑行許可 |
| taxi | 275 | **program releases the parking brake first**, visibly; nose wheel, wheels, taxi light, turn-off lamps | N1 up to 35 % | 停留煞車放開，滑行往 10 跑道 |
| holding, askLineUp | 10 | stands before the marking on the brakes, parking brake stays off | radio | 在等待點停下，等待許可 |
| liningUp | 113 | strobes on | – | 進入跑道 10 |
| lineUp | 10 | landing lamps, NOSE T.O | radio | 已對正跑道 10 |
| takeoff | 133 | roll, rotation, gear, flaps 0 | N1 76–84, wind, `CALLS` | 起飛中 |
| over | – | see 1.4 | engines go on softly | 到達 3,000 呎（或：進入雲中），示範結束 |
**Parking brake afterwards:** set by the user while pushed or taxiing → smooth stop, on when released. [B] Set on the runway: the take-off is held, and begins only with 「開始起飛」. After `stopped`, `returnToStand`, `takeoffAgain` as in I2.
**Take-off plan.** `plannedTakeoff(s)` → `{plan, refusal}` (P3), from now on for displays and tablet, frozen as `m.plan` when the roll begins. `takeoffPlan()` itself never refuses. Refusal: flaps not 1–3; fuel below 1,000 kg (示意). [B] 「開始後推」 asks for 1,500 kg, once, so that nobody is stuck at the holding point; 1,000 kg is asked again there and at line-up. Flaps are asked for after the engine start. **What has to be right before the push-back** (own power, no external power, three units aligned, beacon, FCU altitude above 3,000 ft) is asked at the button and on until the tractor pushes. Every open point names the control that helps next, `openNeeds()[i].control`, down to START, APU GEN or a hydraulic pump. More than 79 t cannot happen: full tanks give 77.05 t.
**Weather.** The page calls `setWeather(s.departure, id)` at each change until the roll; table in `departure-logic.mjs` (示意): clear, cloudy dry, no ceiling; rain wet, 450 m; fog wet, 60 m. So V1 and thrust fit the rain, and in fog the climb ends in the cloud.
**Automatic start.** 10 s after line-up. Never after a reload: [B] every flight restored from any stage after the button carries `held: true`, and it also stands still until 「繼續」, even when only the tractor or an answer was awaited. The same after 「先停在這裡」 and 「再飛一次起飛」.
**Ground spoilers.** `s.groundSpoilers` (0 or 1) is only a request, set in `stopping` when the brakes bite, cleared by `returnToStand` and `takeoffAgain`. `spoilerTarget` = the larger of lever and 50° × request; needs pressure and DC; 50/1.4 °/s, [C] 1.5 s. Nobody else writes `s.spoilers`. The E/WD memo SPEED BRK then asks for the **lever**, not the panels. Save rule: 0 to 50 for all five.
**Texts.** `NOTES` is rewritten: the tow note goes (the tractor now leaves); 「示範程式模擬自動駕駛：推力、煞車、起落架與航跡由程式操作，不是認證的自動飛行系統。數值為示意。」 The header of `takeoff-program-logic.mjs` follows.
**Tractor.** `tugPose(m)` = nose wheel + 6.5 m along heading + nose wheel angle; no own physics; tractor and walking person are in the scene, not in the stand frame. Reused models only.
**Traffic never shares a space with us.** `ownReservation(s)`: outline + 15 m, plus the route up to the next stop, and the runway from line-up on. ~~The two baked road loops keep out of it: from `clearing` on the vehicles of the north road leave when nobody sees them, or fade in .5 s; those of the south road before way 380 m.~~ (both roads are removed; the vehicles of the nose road, v 286 to 294, wait while `needsRoad` of the tractor is true, see `tug/T1.md`) The traffic of `WORK/alive/TRAFFIC.md` must use the same function.
**Lamps** switched by the program: line-up (STROBE, LANDING, NOSE T.O), each with a text. NAV, BEACON, NOSE TAXI are steps of the user. The existing light pools move with the aircraft; no new ones.
**Sound.** Ear in the ship frame. New: `taxi-roll`, `wind` ((IAS/140)²), `gear-run`. Stand sources fade with distance, silent beyond 300 m. Never two voices together; a call more than 3 s late is dropped. Radio pieces for push-back, taxi, line-up, take-off do **not exist**: first subtitles and a click; recordings are own work with a written source.

## 5. Phone interface and guide
**Speed control:** one button 44 × 44 px at the right end of the status row, text `×1`. Tap: chips `×1 ×2 ×4 ×8 ×16` and 「等到完成：慣性校準 剩 4:12」. Not allowed now: dim, not hidden. Limited: `×2` amber and 「轉彎中，暫時 ×2」. Not ×1: green outline, also with the interface hidden. Every load begins with ×1.
**Upright:** the coach box above the dock becomes the departure bar while moving: status, speed and next thing (`滑行 15 kt · 前方左轉`), thin bar, one big button at most. **Landscape:** same box, 320 px, bottom left; the middle third of the windscreen stays free.
| Phase | Guide says | One button | Second, small |
|---|---|---|---|
| before | new order: … APU 引氣 → 關閉外部電源 → 防撞燈 → FD 1、2 → FCU 高度設 5,000 ([B] the rules ask for more than 3,000 ft, so this step is needed) | 「開始後推」 | 「還缺：…」 opens the step |
| push-back | 「把 ENG MODE 轉到 IGN/START」, then masters 2 and 1 | 「帶我去」 | 「停下」 / 「繼續」 |
| pushed, afterStart | 停留煞車; then ENG MODE NORM, APU BLEED off, APU off, 襟翼 1, NOSE TAXI | 「帶我去」 | – |
| taxi | 「飛機自己滑行。可以轉頭看、切到機外」 | 「停下」 / 「繼續滑行」 | 「回到停機位」 |
| lineUp | 「10 秒後自動起飛」, or held: 「準備好就開始」 | 「先停在這裡」 / 「開始起飛」 | – |
| roll, before V1 / climb | V1 之前 / 「示範程式模擬自動駕駛飛行中」 | 「放棄起飛」 (red, gone at V1) / – | – |
| over / stopped | 「你完成了標準流程的練習」 / 「已在跑道上停下，剩 N 公尺」 | 「再飛一次起飛」 | 「回到停機位」 |
May be touched while moving: look, zoom, views, lamps, displays, engine masters. Held with a reason (`heldText`): speed brake, flaps and park brake from the roll on, [B] and the FCU speed knob, because the program does not fly it; AP 1; FCU altitude after the push-back begins. Doors and vehicles have their own question, `standRefusal(s)`. The heading knob stays free. No new gestures, one hand. 「啟動 APU，約需 8 秒」 becomes 「約需 1 分鐘」.

## 6. Failures and odd cases
| Case | What happens |
|---|---|
| Door, cable, vehicle, park brake in push-back or taxi | smooth stop ([B] `stopReason`, which is then also the text of the stage), goes on when settled |
| IRS knob off or not aligned | before push-back refused with the minutes left, [B] without current with 「沒有電源」, and asked on until the tractor pushes; later the aircraft goes to the holding point and waits there, new alignment only while standing |
| Engine master off in push-back / taxi / both | `pushed` waits / stop at .4 m/s², ×1, until both run / same, pressure from the accumulator (示意) |
| Master off in the roll | before V1 rejected by itself, after V1 it flies on |
| Both off in the air | ends: 「示範結束：沒有推力」 |
| Rejected | thrust idle, spoilers out, stays on the runway; systems go on (1.4) |
| Night | runway and approach lamps are there and right. Old lamps of the invented taxiways (v 100–330) are left out when loading; new blue edge and green centre lamps from the pavement table, one draw |
| Rain | drops move with the glass, wet V1, ceiling |
| Page hidden, picture lost | moving: time stands still, voices stop, goes on 1 s after the return. Parked: up to 120 s made up at ×1; keep's rule stays that a resumed aircraft stands still until touched |
| Slower than 4 pictures/s | slower than real, never a jump |
| Reload | saved every 15 s and at each stage. On the ground same place, **standing**, ×1, 「繼續滑行」. `takeoff`, `over`: at `lineUp`, held |
| Broken save | `way` clamped, u, v, heading recomputed with `poseAt`; `inertial` must fit the selector and its duration; unknown stage → stand |

## 7. Cost and what must survive
| Part | Rule |
|---|---|
| Rules | [C] .0002 ms per movement step, .0023 per system step (server). Parked 4/s; moving ≤14 steps per picture at ×16. No allocation in motion, airframe, pose: test counts |
| Cockpit picture | moving: only when a window is in the picture (`outlook.open`) or a display changed. At a stop idle again within 1 s |
| Sun map | section 3; never in a picture with a display upload |
| Outside shadow | box in the ship frame: **straight on needs no redraw**; turning 2° and 250 ms. After `clearing` only aircraft and tractor in it |
| Memory | pavement is geometry ≤40 KB; no new pictures; baked files replaced at about the same size |
| Heat | taxi is the longest stretch (≈6 min); the governor may lower the resolution, never the rate |
To be measured on the owner's phone before release: push-back in a turn, taxi, roll at 75 m/s: 60 pictures/s, p95 ≤20 ms.

## 8. Work packages
Join first: I2 → phone → keep → aircraft → lean → terrain. **The first piece also needs phone and keep** (page files, save rules, procedures). New viewer modules go into `code.mjs`, new state parts get a rule in `state-save-logic.mjs`. app.mjs, index.html, styles.css: only P9. viewer*.mjs: only P6. environment.mjs and land: only P7. Everyone else delivers modules and tests.

**P1 Clock and speeds.** `clock-logic.mjs`, new `time-logic.mjs`, `alerts-logic.mjs`, `runner.mjs`. [A] `procedures-logic.mjs` is not in I2; its new shape is part of P9a. Knows nothing of the movement: steps and limits are handed in.
```
passFrame(clock, realSeconds, {motion, system}, {longest = .25, ease = false})     setGoal(clock, factor, atOnce)     motionShare(clock)
parkedLimits(s, {voice, running}): [{most, why}]     smallest(limits): {most, why: "" | "turning" | "runway" | "radio" | "starting"}
newTime()     chooseFactor(time, n): bool     waitFor(time, id)     endWait(time)     isLimited(time)     afterStep(time, running, limits, alerts): "" | "limited" | "released" | "done" | "alert"
alertsOf(s): [id]     newAlerts(seen, ids): [id]     ALERTS: {id: text}
createRunner({getState, steps: {system(s, seconds), motion?, pose?(s, out)}, running(s), limits(s, running), needsFrames, isMoving, onSteps(report)}):
  {time, before, share, seconds, frame(stamp), tick(now), pause(why), resume(why), jumped(), dispose()}
```
Tests: same end with the existing test movement (`motion-kit`), ×1 to ×16, mixed, ragged; a wait ends exactly at its step; an alert inside a picture leaves ≤1 picture of ×1; an alert that stays does not hold ×1; `frame` and `tick` in any order never count twice; 120 s make-up; every parked row.
**P2a Alignment.** [B] Done. `inertial-logic.mjs`, `sim.mjs`, `controls-power.mjs`, `displays-logic.mjs`, `displays.mjs` (`irFor`), `tablet-checklist-logic.mjs`, the `irs` need in `departure-logic.mjs`, `needsTick`, save rule, `readouts()` 「校準 4:12」. Tests: flags of PFD and ND at 0, 3, 30, 300, 331 s; OFF and ATT; F/O side; save in the middle.
**P2b APU.** [B] Done. `apu-logic.mjs`, `controls-power.mjs`, `sim.mjs`, save rule. `s.apu` is the truth. `apuStarting`, `apuAvailable`, `apuSeconds`, `apuN`, `apuBleed` stay for one release as **derived** fields that only `apu-logic.mjs` writes, because 15 files of I2 and 2 of keep read the first three; one later clean-up removes them. Also adds `motion`, `departure`, `airframe`, `groundSpoilers` to `initialState()` with save rules, so that P3 touches neither file ([B] the rules themselves can only be added where keep is; the restoring functions are `restoreApu`, `restoreInertial`, `restoreDeparture`). Tests: 46 s plus flap; derived = truth at every step.
**P3 Departure and taxi.** [B] Done, not connected. New files beside the plan: `departure-time-logic.mjs`, `reservation-logic.mjs`, `departure-save-logic.mjs`; also touched: `electrical-logic`, `hydraulic-logic`, `alerts-logic`, `time-logic`, `start-checks-logic`. `STAGES` is one table with needs, times and goals. [A] Also: `motion.liftOff` (null, then `motion.seconds` at lift-off; reset by a new roll) with its save rule, and `isMoving(s)` = ground speed > 0 for the runner. `departure-logic.mjs`, `motion-logic.mjs`, `tow-route-logic.mjs`, `takeoff-program-logic.mjs`, `flight-controls-logic.mjs`, `engine-logic.mjs`, `displays-ewd-logic.mjs` (memo only), new `departure-texts.mjs`.
```
TAXI_SPEEDS {straight 8, turn 4, accelerate .3, brake .4, sideways .4}     motion.phase gains "taxiing"     taxiShare(s)
routeAhead(s, seconds): {largest nose wheel angle, metres to the next goal}     movingLimits(s): [{most, why}]     needsFrames(s)
plannedTakeoff(s): {plan, refusal}     setWeather(departure, id)     haltTaxi(s), resumeTaxi(s), stopReason(s)     ownReservation(s, out)
```
Tests: table 0 again; whole departure with a scripted user, same hash at all speeds; each row of 1.5 and 6; parking brake never set at the first taxi step, always set before uncoupling; panels reach 50° and stay; restored `lineUp` never starts alone; rain and fog.
**P4 Airframe, pose, data (new files only).** `airframe-logic.mjs`, `scene-frame-logic.mjs`, `pose-logic.mjs`, `flight-data-logic.mjs` (with `flightModes`).
```
toScene(u, v, out)     writeAirframe(airframe, s, seconds)     poseOf(motion, out)     poseBetween(before, now, share, out)
poseMatrix(pose, out16)     poseQuaternion(pose, out4)     intoShip(pose, p, out3), directionIntoShip(pose, d, out3)     followFrame(old, pose, seconds, still, out)
flightData(s, out)     flightModes(s, out): {thrust, vertical, lateral, fd, ap, athr}
```
Tests: corners of `OUTLINE` against `pointOf` parked, at the hold, on the runway; heading beyond 360° never jumps; no allocation; AP not before 100 ft and 5 s; FD only from `s.fd`.
**P5 Displays.** [B] Done, without the call in every frame, which is P6. `displays-logic.mjs` (with FMA texts and the choice of the next repaint, no extra modules), `displays-sd-logic.mjs`, ISIS and tablet pages. After P2a and P4. Tests: numbers equal `flightData`, never a target; planned speeds say so; ≤15/10/5 per second; unknown = `XX`.
**P6 Viewer and outside aircraft.** a) `viewer.mjs`, `viewer-camera.mjs`, `viewer-light.mjs`, `materials.mjs`, `outlook-logic.mjs`, new `viewer-pose.mjs` (sets `worldCamera`). b) `outside.mjs`, `outside-logic.mjs`, `outside-shadow.mjs`, `environment-outside.mjs`, `viewer-outside.mjs`, `ground.mjs`, `ground-lines.mjs`: group `ownShip` with the pose, group `atStand` with the parked pose; `ground-lines` ignores its matrix today; mirror and open light follow the ship, the apron picture the stand. Tests: `sees`/`reaches` with a turned and pitched aircraft against brute force; parked pictures inside look as before apart from the place; three places outside; shadow redraws on 500 m straight = 0.
**P7 Place.** a) New `pavement-logic.mjs` and `pavement.mjs` from `airport-logic.mjs`: runway 2605 × 60, W and CC 23 m, N1 30 m, fillets, lines, holding marking, 10/28, lamp points; ≤40 KB ([A] 39,186 bytes: no room left, a further apron needs a new limit or fewer lines). **One owner per ground:** [A] within **120 m of the flight deck on stand 88** (`BAKED_GROUND`: u 1392.87, v 278.34) the baked ground picture; outside it the pavement. The rebuilt picture is laid out around stand 88, no longer around the origin; at 120 m one of its rings is 9.6 m deep, at the old circle 13 to 26 m, all eight stands with aircraft lie inside, and no baked concrete ends there without pavement. The concrete in front of the terminal (aprons 1 and 2, extent 示意) is part of the pavement mesh. The circle fits only the rebuilt pictures, so the pavement must not be shown with the old ones. Its shader paint of the runway in `land-shaders.mjs` goes when the pavement is there, and the land sinks .5 m in the whole field box (±1500 × ±330 m; within 700 m of the origin 2.5 m as now); a sloping edge of 4 m closes the step. .5 m is twice the depth step of 24 cm at 2 km. Also `PANE_VS`, lamp filter, traffic rule.
b) Baked layout: `scripts/build-terrain.mjs` takes stands from `airport-logic.mjs`, the terminal gets its outline from the official chart (its front is slanted: v 567 beside stand 4, 587 before stand 9, 591 at the west end; 527 is only the head of a bridge), stands 4 to 11 with their bridges replace the invented gates, no aircraft on W, no own stand 21, no shadow of our own aircraft, no invented parallel taxiway; rebuild `--only atlas,mesh,ground,groundlight,apron,mirror,pano` and, once terrain is joined, `city` ([A] 6 of 9 groups: `apron` is laid out around our stand as well, and all six differ in the draft; only the clouds stay: the atlas now has the numbers of stands 4 to 11), hashes, NOTICE and licence review. `src/environment.mjs` has to place ground rings and apron picture at `groundAround` of the manifest (along 30.37, right −21.66, turned 32°); the panorama keeps the origin. **Time: [A] measured, see WAVE-A.md; about 7 minutes for six groups in full size, the atlas comes on top, `city` 2 to 3 more (estimate).** The remaining risk is the conflict with the terrain lane in this script.
Tests: 100 % of the wheels on the pavement; `fix/near.mjs` as a test ([A] it exists twice: `tests/airport-layout.test.mjs` for the layout of the builder, `tests/pavement.test.mjs` for the built file; there empty `STILL_IN_THE_WAY` with the rebuild): nothing baked within 7 m of the outline on the whole route; the vehicles of the south road pass the aircraft on stand 72 with 3.3 m from their centre line, move that road (2026-12-23: that road is removed); no vehicle in `ownReservation`; pictures of roll and taxi at both runway ends, day, night, rain.
**P8 Crew, tractor, sound.** `tug-logic.mjs` (`tugPose`, `tugVisit`), `ground-crew-logic.mjs`, `ground-layout.mjs`, `flight-sounds-logic.mjs` (`soundLevels`, `callQueue`), then the audio modules after the sound lane, subtitles in `atc.mjs`. Tests: bar length constant; tractor ≥1 m from the nose; no two voices.
**P9 Page.** a) `time-control.mjs`, runner in `app.mjs`. b) `departure-bar.mjs`, `departure-view-logic.mjs` (`departureView(s, time): {text, detail, share, button, second, tone}`), `guide.mjs`, `coach-logic.mjs`. Tests: words of every stage; one button at most; save at 20 random moments gives the same end; browser story in both orientations.

| Wave | Together (no common file) | Then |
|---|---|---|
| A | P1, P4, P7a rules (`pavement-logic`), trial of P7b with `--draft` | – |
| B | P2a, then P9a (one after the other) | **release 1** |
| C | P2b, P5 | – |
| D | P3, P6a, P7a drawing | – |
| E | P6b, P9b, P7b | **release 2**: push-back and taxi |
| F | P8, phone measurement | release 3: take-off and climb, tractor, sound |

**One developer switch** `?depart` covers waves C to E: without it the ship pose is the identity (today's picture) and 「開始後推」 is absent; P7b and the switch-over to the pose of stand 88 go out **in the same pull request**, otherwise the parked aircraft stands beside its painted stand.

**Release 1 = P1 + P2a + P9a:** the three inertial systems really align for 5:31; attitude after 30 s, heading after 5:00, position after 5:31; the status row counts down; `×1 … ×16` with 「等到完成」 makes it 21 s with the same end. Nothing outside the cockpit changes.
**First thing that moves (end of wave D plus the group parts of P6b, with the switch):** the push-back. [C] It needs no rebuild: nothing baked is within 48 m, the terminal stands there and glides past. The taxi does need P7b, because the baked terminal blocks W. Without the switch only after P7b, because the old painted stand and the baked shadow of our aircraft lie 45 m beside us.
Each pull request with the four checks of AGENTS.md; P1, P2b, P3, P4, P6 change no picture without the switch.

## 9. For the owner
1. The aircraft taxies with own engines (newer decision, VISION); the older wish was the tractor to the runway.
2. The take-off begins by itself 10 s after line-up, never after a reload. Alternative: always wait for a press.
3. The parking brake after the push-back is a step of the user; its release for the taxi is automatic.
4. AP 1 and A/THR are shown as a simulated autopilot that really flies the numbers but cannot be operated.
5. This ends straight ahead at 3,000 ft: 「航跡為示意，不是公布的離場程序」.
6. The terminal moves south to its real place, with the slanted front of the chart (v 567 to 591), 127 to 151 m farther than the invented one (v 440). Buildings stay 示意 until they get a real layout.

## 10. Criticism not taken as written
- "STAND changes, so everything baked is wrong": rejected as a must; the scene keeps its origin and the aircraft gets the pose. Only what stands in the way is rebuilt.
- "The baked lamps are wrong at night": not for the runway, [C] they lie on it; true for the taxiways, they are replaced.
- North road at v 190 and 200: only if `STAND` moved. Here it is v 212 to 222, but the crossing exists, so the rule and the test are taken. **2026-12-23: that road is not in the real layout and is removed from scene, vehicles and tractor rules; no crossing is left at the push-back.**
- "19 files read the APU fields": 15 in I2, 2 more in keep; the split into P2b is taken all the same.
- "Ease every change of the factor": not for warnings and stops, the owner wants ×1 at once there.
- "Leave out the FMA": only its own module and painter; the owner wants to see that the autopilot flies.
All other points are built in above.
