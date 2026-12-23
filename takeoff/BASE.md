# Common base of the take-off work (2026-12-23)
Clone `WORK/lanes/takeoff-base`. Not pushed. P9a, P9b, P6 and the tractor drawing start here; `takeoff-a`, `takeoff-b`, `t-*` and `takeoff/join-keep` are older.

| Branch | Stands on | Tip |
|---|---|---|
| `lane/takeoff-base` | integrate4 **2abe710**, as ordered | 8c24191 |
| `lane/takeoff-base-next` | integrate4 **c04e170**, which replaced 2abe710 during this work, and one test commit e2b3b03 | 086bbd2 |

**Better start from `lane/takeoff-base-next`.** The ten commits are the same. 2abe710 has faults that c04e170 repairs (section 6). e2b3b03 is a copy of the change to `tests/browser-story.mjs` that lay uncommitted in integrate4; drop it when integrate4 has its own.

## 1. Commits
Numbers of `lane/takeoff-base`; unit tests of each commit alone.

| Commit | From | What | Unit tests |
|---|---|---|---:|
| dd3bf0c | 0299976 | clock, speeds, alerts, runner | 654 |
| 1907325 | ac880ee | pose, moving parts, flight data | 677 |
| bb2c001 | c628190 | pavement rules | 691 |
| 640e59e | 17eaf80 | alignment 5:31 + join: save rule, new shape of `runningProcedures()`, no gaps in a ground service, `closingText()` | 700 |
| 639c6f6 | 1dc5f4c | real APU + join: `restoreApu()`, cooling and running down in the list | 706 |
| 513b7a8 | 1e3a391 | displays show the movement + **parked heading 155** (section 2) | 722 |
| 6cb95b0 | 183f4b5 | departure and taxi + join: `restoreDeparture()`, N1/N2 to 120 %, spoilers to 50° | 764 |
| f3822cc | 485a6ba | idle thrust, slower turn in the push-back | 765 |
| 800152a | 903303c | tractor with tow bar, people | 780 |
| 8c24191 | 79bb67f | one plan for each stand, brake before the tractor connects | 789 |

All pass, none skipped. On `lane/takeoff-base-next` the unit tests ran at the tip only: 789 pass. `node --check` and `verify-assets.sh` pass at the end. `keep-join.patch` is completely in, divided over the commits it belongs to; there is no commit "join".

## 2. Decided here
**Parked heading.** `PARKED_TURN` in `src/scene-frame-logic.mjs` (32.2°) is the only number. `flightData()` takes it off while `motion.phase` is `parked`, so PFD, ND, standby instrument and tablets all say 155°, as the windows look. From the push-back on the real heading is shown.
- P6 with `?depart`: the scene is then drawn from the pose, so the number has to be 0 there, from the first picture on. Decide it in this one line, nowhere else.
- P7b removes the constant, its use in `flightData()`, the sentence in ARCHITECTURE (「飛機移動時的顯示器」), and changes 155 to 187.22 in `tests/airframe.test.mjs` and to 187.25 in `tests/displays.test.mjs`. Both tests fail on purpose if the number goes too early.

**Screen awake during the alignment**: yes, it is in `runningProcedures()`; the wake lock, the start screen and later 「等到完成」 use the same list.

**Joining the last tractor commit (79bb67f)** in `departure-logic`:
| Kept from takeoff-b | Taken from t-tug |
|---|---|
| `SET_UP`, `TO_PUSH`, `powerStep`, both fuel limits, needs with a control that depends on the state | `stageSeconds(s)`, `holdAt`, `tugPlan(OUR_STAND).seconds` |
| restored flight: `held` and `stoppedByUser` true | `brakeToConnect`, and the brake before the tractor sets out |
| `left: null` while something without a control is waited for | seconds of a restored stage limited by `stageSeconds(s)` |

New lists: `TO_CALL_TUG = [brake, ...TO_PUSH]` and `TO_CONNECT = [brakeToConnect, ...TO_PUSH]`; `CLEAR_STAND` is gone. So until the tractor pushes, own power, alignment, beacon, altitude, doors, vehicles **and** the brake are asked for. One new test holds both together.

**Browser tests changed because the times are real now**
- `browser-story`: `followGuide()` fills the list `waited` again (words of the guide and the alignment at each wait). This is what the trial had left open.
- `browser-keep` (`save`) and `browser-touch` (`strip`): wait 66 s instead of 8 s for the APU. The trial had missed both.

**Saves**: VERSION stays 1. Tried with saves written by integrate4 at each of the 20 steps of the guide: nothing is dropped, the guide goes on at the same step, but the units align again.

## 3. What the page does now
Visible: alignment 5:31, APU 66 s, tablet page 離場, real data on the displays. The aircraft does not move, no button starts the departure, time runs at ×1.
**Cost**: no new draws, triangles or pictures. The program of the start page grows from 67 to 93 files, 138 to 209 KB compressed, because `sim.mjs` and the save rules need the departure and tractor rules. `tugPlan()` (about 60 ms) is not computed at the start. If that is too much, load the rules behind the start screen; nobody has done that.

## 4. Open for the next packages
All of WAVE-B.md section 4 still holds (runner, `heldText`, `standRefusal`, `setWeather`, 「繼續」 after a reload). Added by the joins:
- P9: `closingText(s)` exists in `guide.mjs`, no page module shows it yet; the end words of `coach-logic.mjs` do not mention that the alignment goes on.
- P9: call `tugPlan(OUR_STAND)` once while loading, so that the 60 ms do not fall into the press of the button.
- P9: the crew's 「請放開停留煞車」 may only be said after `tugPlan(OUR_STAND).brakeUntil` (second 44.5 of the coupling).
- P6b: the outside lane has a second `parkedAirframe()` in `aircraft-moves-logic.mjs`; keep one when both are there.
- P8, terminal stands: no tractor without tow bar yet; asking for that plan throws with the reason.

## 5. Moving everything onto the merged main
Never merge this branch: main gets integrate4 with a new history, and git would see all of it twice. Take only the commits after 2abe710:
```
git fetch origin main
git switch -c takeoff-on-main lane/takeoff-base
git rebase --onto origin/main 2abe710
```
A lane that grew on this base: `git rebase --onto <new base> <old tip of lane/takeoff-base> <its branch>`. Write down the old tip before moving (`git tag base-old <tip>`).

For `lane/takeoff-base-next` the old base is e2b3b03 instead of 2abe710.

**Tried** twice: onto one commit made of all of integrate4 on a8da27f, and onto c04e170 (that is `lane/takeoff-base-next`). No conflict, 789 tests pass, assets verified. The real merged main does not exist yet, so that is not tried.

**When the outside lane is in main as well** (integrate-outside e270ae7, looked at with `git merge-tree`), these conflict because of this work:
| File | What to do |
|---|---|
| `src/code.mjs` | keep both lists; `ground-path-logic` leaves `outside`, `tablet-departure-logic` joins `cockpit`; `tests/code.test.mjs` names every module that is wrong |
| `docs/ARCHITECTURE`, `docs/REFERENCES`, `docs/ROADMAP` | keep both; the row M5f is ours, their row for the ground is M5i |

`docs/WORKLOG`, `src/download.mjs` and `src/environment.mjs` conflict there because of integrate4, not because of this work; see INTEGRATE4.md.

After the move: all unit tests (at each commit: `git rebase -x 'node --test tests/*.test.mjs' <new base>`), `verify-assets.sh`, then the browser parts below.

## 6. Browser parts
Software rendering, one at a time. Logs in `takeoff/base/browser/`, those of the first run in `on-2abe710/`.

| Part | On 2abe710 | On `lane/takeoff-base-next` |
|---|---|---|
| story, phone, guide | **fails**: the test looks for the name on the panel, "L 1" | passes |
| keep, phone, save | **fails**: the offer pushes a line of the start screen out of sight | passes |
| screens, phone, windows | **fails**: long subtitles leave their place at a tablet, 851x393 | passes |
| touch, phone, strip | not run | passes |
| touch, phone, end and waiting | not run | passes |
| story, desktop, mistakes | passes | not run |

The first two failures are also in the logs of integrate4 without the take-off work. The third was not run there; it went away with the styles of c04e170.

**Not run**: story guide on the desktop, story mistakes on the phone, all other parts of keep, touch and screens, and the tests for smoke, hands, controls, taps, network, chatter, outside and lean. Nothing was measured on a real phone.

