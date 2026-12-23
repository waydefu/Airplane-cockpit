# Phone interface and sound, joined on main a8da27f

Clone lanes/integrate4, branch lane/integrate4, not pushed. This is the content of the next pull request.

| commit | what |
| --- | --- |
| 3cc22bc | Controls by hand (integrate3) |
| 42c6f86 | Last flight (integrate3) |
| 82f15c5 | Less memory (integrate3) |
| d0bb745 | Fix of the review: hidden interface, order of "back" (integrate3 edd295e, cherry-picked) |
| a164d82 | Phone interface, joined; new pictures for README and the preview |
| f906e87 | Sound, joined |
| 333d070 | Merge of main df358c5 (PRs 45 and 62: records, STANDARD, calmer browser tests) |
| b6f96be | Browser test: sound after resume, hidden page, outside, lost graphics context |
| 8466dad | Fix: a tap right after a slide on a panel was lost about once in three |
| fbb9622 | Documents of the whole pull request; AGENTS.md as in main again |
| 1b8ad14 | Fixes after the two reviews of the joined state, with tests and documents |

integrate3 has nothing newer than edd295e, which is in as d0bb745. The fixes are a commit of their own: they touch files of several lane commits, and folding them in would change every hash that other lanes sit on.

b415781 sat on dbbb231 and not on the tree of a8da27f (it lacked d7f9283, subtitles beside tablets), so the three commits of integrate3 were put on a8da27f anew. Their final tree is identical to 8c77712. Tag `i3base` = state before the phone commit, with the fix (d0bb745).

**Main moved** while this was joined: df358c5 instead of a8da27f. It was merged, not rebased, so every hash above stays valid; the lanes t-clean, t-page, t-view and t-look sit on 82f15c5 or its ancestors. Tag `before-main` = f906e87. Conflicts: WORKLOG (both kept, in order of time), browser-controls and browser-outside (same fix twice).

## Decisions

- **Closer is one thing.** The guide no longer shifts the picture by itself. `mark.closer(step)` gives a pose, `viewer.setView(id,{closer})` goes there, and viewer-camera keeps the usual view as `farther`. So 退回, the key of the phone and two quick taps work as after a finger.
- **The ring is computed from `viewer.goal`**, the pose the picture has or is going to. viewer-camera reports every move with `onMoved(how)`: "hand" takes the ring away, "turn" computes it anew, "view" frames the control anew. guide-mark.mjs has no listeners on the canvas; pointer.mjs is the only one there.
- **A hand goes first.** `viewer.inHand` is true while a finger is down or a control is selected. The guide then neither moves the picture nor puts the control away; it asks again every 300 ms. A selected control has the ring of the 3D view, not that of the guide.
- **What covers the picture** is given by app.mjs `uncover()`: bar, strip, panel or dock. `keepClear(boxes, cover)` takes several boxes now; `bringIn(id, free)` takes the free part.
- **Bar and strip**: upright and on a computer the bar stands above the strip, on a phone on its side beside it. The strip never moves for it. The bar uses the materials of the lane (caps, glass, case), no colours of its own.
- **Small screens**: selecting a control in the picture closes an open panel; opening a panel puts the control away.
- **Tablets**: beside the glass the strip is a narrow column. Upright a subtitle takes the place of the strip, below the glass.
- **Back**, top to bottom: about, manual, bar, list of steps opened from another page, panel, 退回, hidden interface, card of a part. This is the order of the fix in integrate3.
- **End of the guide**: the save has `guide.told`. Words that were read do not come back; words still on show do. Saves without the field count as read.
- **One resize listener** for the interface (ui.mjs) and one for the canvas (viewer.mjs). That of grip-panel.mjs is gone.
- **sounds.mjs** is new: starting sounds, radio demo and random exchanges moved out of app.mjs, which had passed its 400 lines. No change in behaviour.
- **Start page**: the picture of the lane and the two buttons of keep, one set of rules.
- theme-color of page and manifest: #10161c.

## Reviews of the joined state

Two, independent of the work: one played the guide, one read the code. Fixed in 1b8ad14:

- **Dark band over the 3D picture** (upright phone, tabs 引擎, 燃油, ECAM). `.tabs-bar` and `.sheet-head` were sticky in one opaque colour, and Chromium then leaves out the covered part of the canvas, mirrored top to bottom. Now `--sheet-bg`. Rule: whatever sticks or floats over the canvas is slightly translucent. style.test looks for it, and browser-touch `low` measures it. Only a screenshot of the whole page shows it, a clipped one does not. Seen in headless Chromium only; whether a phone ever had it is not known.
- **Own place outside**: `showOutside(id,{own})`, `writeOutsidePose(...,{own})`. After walking or zooming, turning the phone changes only the field of view. An open card of a part stays open then, because the view stays.
- **Tablet in landscape with a panel**: the column of readouts is for the closed panel only.
- **Lowest phone (up to 700 px, upright) with a panel**: 退回 is hidden until the panel is closed, there is no room for it beside the ring.
- **One name for the inertial knobs**: IR n as engraved, not ADIRS n. These three have no `panelLabel` any more; other controls keep theirs.
- **Said twice**: `answerOf()` puts the name in front only if the message does not begin with it; `.coach.is-told` hides an answer that the strip gives anyway.
- **Back to the 3D cockpit after the ground crew**: `lent` in app.mjs, only when the guide itself opened the page of the ground over the 3D picture.
- Documents: sound after a lost graphics context, number of frame flashes, why the panel shows OFF without power and the 3D cockpit does not.

Not changed, with the reason:

- MASTER 2 against ENG MASTER 2: the plate says MASTER, the sentence above it names ENG MASTER in full.
- The strip moves with the height of the page: decided, it leaves more of the 3D picture. The extra jump from doubled answers is gone. To be judged on a phone.
- "Back" outside and at the tablet does not lead to the seat: as MANUAL says; the first press only warns and progress is kept. A decision of the owner.
- Dragging has opposite directions inside and outside: decided, in MANUAL, with a switch in the settings.
- Closer pictures look a little crooked: a pose turns the head and has no roll. Needs a roll in poses, in look.mjs and in the ring; for later.
- BAT without its OFF light in the dark 3D cockpit: correct, the light needs power. MANUAL explains it now.

## Sound

Own commit, can be left out alone. ROADMAP number M5j (M5h real times, M5i ground). `setPlace(next, eye)` and `setEar(eye)` go through sounds.audio. CI job browser-sound on the desktop only: it gives numbers, the same in every layout.
First visit, counted by the browser without what came from its cache: 21.7 MB as files, 19.9 MB as the public host sends them (it compresses programs, styles and lists; gzip level 6 assumed, the CDN's files were weighed for real). Outside 5.3 and 5.2 MB. The texts 20 and 5 stay. The earlier 24.0 MB had counted files twice that the browser took from its cache.

## Traps for later lanes

**The history below is new.** Lanes that grew on b415781 or 8c77712 (all t-*, takeoff-a, t-systems) must not be merged as they are: git then sees the controls twice and reports twenty conflicts. Take their own commits only: `git cherry-pick b415781..lane` or `git merge-tree --merge-base=b415781`. Tried that way on this state: t-departure, t-tug, t-pose, t-airport, t-pavement have no conflict; t-clock and takeoff-a only ARCHITECTURE.

Outside lane (integrate-outside e270ae7), tried: ARCHITECTURE, REFERENCES, ROADMAP, WORKLOG, index.html, download.mjs, environment.mjs.
- index.html: links of both notices, the ground's and the sound's archive.
- download.mjs: `name=known||storedAs(href)`.
- environment.mjs: `low`, `ambient` and shapesOnGpu of lean AND the land of the ground. Everything the land uploads must let go of its arrays too, and what moves or arrives must ask for a picture; browser-lean says whether it does.
- ROADMAP: ground is M5i.
- Pictures of the panel "地勤" and MANUAL: the lane's outside texts, our names of the pages (「車輛人員」「艙門」).

Take-off lane, t-systems (31349da), tried: ARCHITECTURE, ROADMAP, app.mjs, audio-samples.mjs, audio.mjs, guide.mjs, audio.test, browser-screens, browser-story.
- app.mjs `refresh()`: the strip is written by coach.mjs only. Keep `coach.update(...)`, drop every `qs("coach…")` of the lane. `closingText(state)` belongs into coach.mjs, not into a toast. "校準" joins the lamp's test.
- app.mjs, kept state: goes through state-save-logic.mjs now. `restoreApu` for older saves belongs into its RULES/openSave, and every new field of the state needs a line in RULES (tests/state-save.test.mjs fails otherwise).
- audio-samples.mjs: the recordings are in audio-items.mjs. Of the lane take only the speed of the APU (`apuSpeedSettles`, `stepApu`).
- app.mjs has 394 lines of 400. A new feature needs its own module; test "modules stay readable in size".
- Every new control needs `views` and, if it is turned, `grip`; the guide finds it through cockpit.opt.json.
- Every step of the guide needs `why` and `short`; a wait needs `wait` and, only if the state knows it, `share`. The numbers in browser-touch (13, 20, "7/20") change with new steps.
- A new part over the picture: add it to `ABOVE`/`BELOW` in guide-mark.mjs, to `uncover()` if a selected control must not lie below it, and to createLayers() if "back" should close it.
- New views in flight: the ring needs the pose from `viewer.goal`; a cockpit that moves in the world does not matter, poses are in aircraft coordinates.
- Selected targets stay targets: the glass window of the bar shows the FCU's chosen value, never the flight state.

## AGENTS.md

3cc22bc (the controls lane, also in integrate3) had changed the list of modules. The last commit here puts the file back to what main has. DECISIONS-2026-12-23 (8) and HANDOVER in main say that the owner agreed to an update with the next pull request, while my task said not to touch it: the coordinator decides. The text of the controls lane: `git show 3cc22bc -- AGENTS.md`; the lines still missing there:


- sounds.mjs 負責啟動聲音、塔台與隨機對話；coach.mjs 負責引導列；guide-mark.mjs 負責 3D 畫面上的引導框；panel-slide.mjs 負責面板控制器的滑動；panel-pages-logic.mjs 負責分頁的底板。
- pointer.mjs 是唯一監聽畫布手勢的模組；grip-panel.mjs 負責操作列與「退回」；markers.mjs 負責 3D 藍圈；viewer-camera.mjs 負責鏡頭，任何移動都經 onMoved() 通知。
- state-save*.mjs 負責存檔，新增狀態欄位要寫進 RULES；awake.mjs 負責螢幕不關閉；layers.mjs 負責返回鍵，新增會蓋住畫面的元件要加一層；start-screen.mjs 負責開場的「接著上次」。
- gpu-only.mjs 負責上傳後放掉副本；graphics-watch.mjs 負責繪圖環境遺失；picture-levels.mjs 負責離開後降低貼圖；outlook-logic.mjs、ambient-logic.mjs 決定要不要畫窗外。
- audio-items.mjs 是聲音的唯一清單；mix-logic.mjs 負責混音規則。
- 顏色與材質只用 styles.css 開頭的變數；淺藍是下一步，琥珀只表示注意。

## Not in here: t-clean (b225dcb)

WORKLOG in main and DECISIONS say that the replacement of the air sound marked GPL v3 and of the scanned card goes with the next feature pull request. It was not in the task, so it is not joined and the texts say so. Trial with `git merge-tree --merge-base=b225dcb~1`: conflicts in LICENSE-REVIEW, audio NOTICE, build-audio.sh, verify-assets.sh; for the sounds there is clean/sound-join.patch. If it is joined: change the last section of PR-next.md, the line in HANDOVER 「還沒解決」, and the sentence on GPL v3 there. The five recordings that the sound lane adds were looked at: two without a tag, the others say CC0 and GPL 2.0.

## Checks

After the reviews everything ran again on 1b8ad14, software rendering, one browser at a time through the lock: node --check of src and tests, 647 unit tests, verify-assets, and every browser test of the CI in all its layouts, in parts (smoke with 16 network cases, controls, story, outside, chatter, screens, keep, lean, hands, touch with 15 parts, sound). All pass. The files served were compared with the clone. Smoke and the network cases drops to modules and outside ran before the last amendment, which changed four test files only (coach.test, browser-controls, browser-hands, browser-story) and nothing of the page; those browser tests ran after it.

- browser-controls and the guide on the phone first failed in this round: they expected the doubled answer ("BAT 1：BAT 1 → AUTO"). The tests follow the new wording, compare the whole text as before, and coach.test now checks the answers of all controls.
- The new tests fail on the program before the fixes: own place outside, tablet with a panel, ring on the lowest phone, way back from the ground crew, and the dark band (tested with only the old colour of the tabs).
- network slow to apply, and outside on the desktop, ran into the time limit of a turn once (exit 124); both passed with a full turn.

- Before the reviews browser-touch `slide` failed once. Not the test: in 6 of 16 quick repeats the browser sent no click, because it was gliding after the slide. Fixed in panel-slide.mjs (preventDefault on touchmove while sliding), 0 of 64 with it. The same tap after looking around in the 3D view: 0 of 20 lost.
- Not run: a CI on the server, any real phone. Nobody has listened to the sound of the joined state; browser-sound only gives numbers. Nothing here says anything about the frame rate of a phone.
