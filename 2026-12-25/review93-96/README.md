# #96（eaa188b）與 #93（af99734）的第三次複查

沒有參與的人找，另一個人逐項重現。英文是複查者的原文。#96 的四項已在 933ed9a 修；#93 的修正進行中。

## lights-look

### Night take-off seen from outside: a white-hot spot appears on the runway ahead of the nose as soon as the nose lifts, and stays for about 3 seconds

- 位置：src/ship-light-logic.mjs:97 (BOUNCE, defined at :30)
- 判定：屬實，blocker
- 情形：21:00, outside view, landing and nose lights on, take-off. At about 1.7 degrees of pitch a round, burnt-out patch pops up on the asphalt some 9 m ahead of the aircraft's origin. It is brightest at 3.3 degrees and fades until just after lift-off. BOUNCE is meant to light the belly from the lit ground, but it is a point light fixed to the aircraft at y = -4.3, only 0.3 m below the ground (y = -4). When the nose comes up, that point rises out of the runway and shines down on the ground itself. On asphalt it is multiplied by SENT_BACK (2.3) as well, and it is not compressed as the real beams are.
- 建議：Never let BOUNCE light level ground: for example multiply its term by (1.-level), or give shipLight() a way to leave it out for pavement, ground picture and land. Also fade it with the height of the source above the ground. Put the term into the JS version, so that the take-off test covers it.
- 重現：Confirmed with my own runs. (1) I evaluated the BOUNCE line of the GLSL in scene coordinates through advanceMotion from roll100. The point [-9,-4.3,0] lies 0.30 m under the runway at pitch 0. It breaks through at about 0.7 deg and stands 0.32 m above it at 1.5 deg. The light on the ground below it is 5.4 at 1.5 deg, 19.0 at 3.4 deg, 8.0 at 5.3 deg, 4.0 at 7.2 deg, 1.8 at 10 deg and 0.5 at a height of 2.9 m, before SENT_BACK. (2) In the browser at 21:00 I used the page's own default views, not a chosen pose, and patched in a switch for the BOUNCE term alone. At pitch 3.3 in outFront, the asphalt beside the centre line reads 244 to 247 with BOUNCE and 81 to 86 without it. The pool is several metres wide and lies in the middle of the default front view. It also shows in outFrontLeft (pixel 255 with, 217 without). At pitch 0 there is no pool. It is clearly visible for about 3 s and fades out around lift-off. The unit test for the take-off uses luxAt(), which leaves BOUNCE out, so it cannot see this. I keep blocker because main has no such term, and every night take-off with landing lights watched from the default outside view shows it, which is the main scene of this change. It is purely visual. Pictures: （本機）review3/refute/c1.png (left with BOUNCE, right without). I held the pose and stepped the motion; I did not record a live run.

### At 2,000 ft the nose and the inner side of an engine are still lit by 'the lit ground', which is no longer there

- 位置：src/ship-light-logic.mjs:97
- 判定：屬實，should-fix
- 情形：Night climb with the landing lights on, gear up, outside view from the front and below. The radome and the belly under the nose shine grey-white against a black aircraft. No lamp points at them and the ground is 610 m below. Switching the landing lights off makes the whole nose black at once. BOUNCE rides along with the aircraft and knows nothing of its height.
- 建議：Scale the BOUNCE term by the height above the ground, so that it is gone some 10 to 15 m after lift-off. One uniform set in environment.mjs or viewer-pose.mjs is enough. It is the same change that cures the spot on the runway.
- 重現：Confirmed for the nose and the belly under it, refuted for the engine. At 600 m, gear up, landing lights on, 21:00, I switched only the BOUNCE term on and off. In the default views outFront and outFrontLeft the radome and lower nose are grey-white with it and black without it. The term has no height in it: uBeams and uBeamFrame are its only inputs, and landing stays at full strength in viewer-pose.mjs with the gear up. The pale inner side of the far engine cowling stays just as bright with BOUNCE off, so that light comes from the landing beam itself (its spill). The reviewer's on/off comparison switched the landing lights, which removes both. Scaling BOUNCE by height cures the nose and will not change the engine. Pictures: （本機）review3/refute/c2.png (left with BOUNCE, right without).

### From the flight deck the marshaller's wands are lit at noon in rain and fog, and in fog they melt into one big fireball; from outside at the same moment they are off

- 位置：src/environment.mjs:362 (condition extra.uOn>.02) with :117 (low); size: src/wand-lamps-logic.mjs (SIZE 4.2, SOFT 5) in POINT_VS
- 判定：屬實，should-fix
- 情形：12:00, fog, captain's seat, start clearance given. A large blurred orange ball hangs over the apron ahead, with no person under it. Go outside: the marshaller holds two unlit orange sticks. In rain at noon there is an orange smear instead. On a clear morning at 05:36 it is the other way round: lit outside, nothing seen from the seat. The user asked for wands that are off by day and the same from both places.
- 建議：Decide on both sides by the same number, darkFor(uAmb.y+uSun.y), and use it for their brightness inside too. Give the wand points a kind of their own in POINT_VS, or a cap on the size, so that fog does not enlarge them like floodlights.
- 重現：Confirmed in the page with the start clearance given. Fog at 12:00: outside rule darkFor = 0.00, flight deck uOn = 0.55, wands placed. From the captain's seat there is one blurred orange ball about 50 px wide in an 800x500 picture; from outFront at the same moment the marshaller holds unlit sticks. Rain at 12:00: 0.07 against 0.40, wands lit. In my picture these are two separate orange spots, not one smear. Clear at 12:00: off on both sides, correct. Code path: environment.mjs passes extra.uOn>.02, and uOn is max(lamp, low) with low .55 in fog and .4 in rain at any hour, while ground-people.mjs uses darkness(). POINT_VS multiplies the size of kind 5 by 1+3*(1.2+1) = 7.6 in fog. The dawn half is also true but short: once the sky has settled the outside rule gives 0.68 at 5.55 h, 0.53 at 5.6 h and 0.25 at 5.7 h. uOn is 0.33 at 5.4 h and already 0 at 5.6 h, so the wands glow outside and are missing from the seat for roughly ten minutes. That nobody is drawn under the light is by design, since the flight deck does not load the ground crew. Pictures: （本機）review3/refute/c3.png. I found nothing in the repository that records the user's wish, so I could not check that part. I did not try phone resolutions.

### An invisible box where the old tug stood hides stars and light wands during coupling and the start of the push-back

- 位置：src/ground-vehicles.mjs:202 (boxes), src/ground.mjs:88, src/lamp-sight-logic.mjs freeOfBoxes()
- 判定：屬實，minor
- 情形：The departure has begun and the push tractor has driven to the nose. Look from low at the front right, for example (-28,-2,-12.5), across the place where the tractor was parked. Landing and nose lights have no star, and all four wands of the two wing walkers are dull sticks, although nothing stands in between. Three metres to the side the star and one pair of wands light up suddenly. With ownTug the parts of the old tug get size 0, but its box of 7.4 x 2.8 x 2.2 m stays in the list that stars.prepare() uses. The ground shading already leaves it out (ground.mjs passes a filter when ownTug is set).
- 建議：Mark the box as hidden while ownTug is set; freeOfBoxes() already honours `hidden`. Or leave it out of what beforePicture() collects. Add a test for it.
- 重現：The defect is confirmed, but it is narrow. At coupling:56 with the eye at (-28,-2,-12.5) and the lights on, 11 stars are drawn. Leaving out only the 7.4 x 2.8 x 2.2 m box at (-19.86,-8.4) gives 31: the landing and nose lights and the wands of both wing walkers appear. ground-vehicles.mjs sets the size of the old tug's parts to 0 when ownTug is set, but its box stays in ground.boxes and has no `hidden`, and freeOfBoxes() would honour that flag. I lowered the severity because of how few places are affected. None of the six default outside views loses any of the aircraft's own lamps to this box. On a grid of eye places 14 to 60 m around the aircraft, a bright lamp of the aircraft is blocked from 0.9% of them, all with the eye 2 m or less above the ground and in one sector of about 16 degrees. Wands are blocked from 3.4% of places. So the user must drag the camera low to the front right during that stage. Nothing breaks, and the fix is one line. Pictures: （本機）review3/refute/c4.png (as it is, without the box, and from beside it). I did not check later stages of the push-back in the browser.

### 看過、沒有問題的

READ: AGENTS.md; the whole source diff against origin/main (abef25d) except the encoded table in lamp-sight-data.mjs; the docs diff; the new tests ship-light and lamps; the removed test ground-light.

UNIT TESTS RUN, all pass: ship-light 11, lamps 13, outside 9, aircraft 17, night-shadow 7, pavement 15, land-draw 8, architecture 4, performance 23, code 4. GitHub check runs of this HEAD: the 20 entries I listed are all success, among them browser-outside and browser-depart on the phone.

BROWSER (own server, software rendering, 800x500 to 960x600, one browser at a time; several runs took 1 to 2.5 minutes, longer than asked). Pictures looked at:
- Stand: 21:00, 05:05 and 12:00 (at 12:00 the sky picture had not caught up).
- Push-back at 60 m: 21:00, 05:05 and 12:00.
- Runway from the captain's seat, lights on and off, and in the rotation: 21:00 only.
- Outside in rotation and lift-off, at 500 ft and at 2,000 ft: 21:00 only.
- Rain and fog.

FOUND IN ORDER:
- Stars behind the fuselage, engine and people are right, also at the cheapest quality and by day.
- Stars return after the outside view was released and loaded again: twice, with geometries 246, textures 65 and programs 46 each time, so no leak. After a lost graphics context the object draws again (the wands show); the lamps were off then because ?depart starts the state anew.
- The aircraft loses the floodlight without a visible step at 60 m of push-back and is dark on the runway.
- Cabin and cockpit windows are right with displays only, with the dome light on and with no power.
- The light cone has no edge at its range in the numbers I computed. By day it returns early.

DRAWS AND TRIANGLES, head / main:
- Flight deck: 40 / 40 draws, 271,393 triangles both.
- outFrontLeft 21:00: 49 / 49, 486k / 504k.
- outFront: 44 / 46, 458k both.
- Far view: 45 / 47, 483k both.
- 05:05: 44 / 46. 12:00: 42 / 42.

COST: beams on against off, lowest quality, software renderer on a busy machine: median 283 against 222 ms, with much scatter. stars.prepare() together with the haze step takes 0.42 ms on this computer.

TESTS: the ray tests went away together with the ray code and new ones cover the beams. No remaining test was weakened. BOUNCE and the beacon's light on the ground have no test (the old test of falling with the square of the height is gone).

NOT CHECKED:
- A real phone: frames per second, shader precision, heat.
- The integral-light knobs; I only saw in the code that the glow of the panels from outside depends on AC power alone.
- Vehicles driving in front of a lamp in a live picture (unit test only).
- Lights during turns and on the taxiway.
- Whether landing lights visibly brighten hills several kilometres away; the numbers suggest a little.
- Main's own pictures of rotation and push-back.
- Full browser suites, verify-assets.sh and a new bake of the lamp table.

No tracked file was changed. Both of my servers are stopped.

## full-flow-rules

### When boarding is done, the countdown says "登機旅客已離開" (the boarding passengers have left)

- 位置：src/waits-logic.mjs:56
- 判定：屬實，should-fix
- 情形：This is the normal flow with the default numbers. The guide waits for the slowest item, the passengers. When the last one sits down, the green chip that leads on reads "登機旅客已離開 跳到下一個", while 144 people are on board. finishedText() adds "已離開" to service.crew. That is right for a truck and wrong for passengers.
- 建議：Give the service its own finished sentence, for example a `finished` field "旅客都坐好了" beside `awaited`, and use it in finishedText(). If nobody came on board, it must not say so. Add a test for boarding.
- 重現：Confirmed on the default guided path. I followed the guide in node: the last procedure it waits for is `boarding`, and finishedText(s,"boarding") returns "登機旅客已離開". At that point 144 are aboard and s.last is "旅客都坐好了". coach.mjs passes this text as `ready` to chipView, which shows it with "跳到下一個". I opened the other reviewer's board.png and it shows exactly this green chip. waits-logic.mjs builds the text as service.crew + "已離開" for every service that is gone, with no exception for boarding. It is a false sentence that every guided user sees. I did not run a browser myself.

### Pressing ＋ while a crew packs up reopens its finished visit: buttons lock, the guide says "加油入座中", and an increase during boarding is lost

- 位置：src/load-logic.mjs:72
- 判定：屬實，should-fix
- 情形：(1) Fuelling is finished and the truck is packing up. The user presses ＋ on 加油量. changeLoad() deletes ended.fuelling although the old visit is still there. The panel then says "正在照這個數量做", both buttons refuse with "地勤已經照 5,500 公斤在做，做完才能改", and the guide waits for "加油入座中" (fuel taking its seat). Catering and the holds behave the same way.
(2) Boarding is ended early while people are still walking. The user presses ＋. The panel says 156 are being worked on although only 33 come. When the visit ends, `ended` is set again, so the guide never asks for the others.
- 建議：Decide "at work" from the visit (not leaving, not already ended), not from the flag that also means "do not ask again". Keep the wish for more in its own place, so that toCall() asks once the old visit has gone. In workText() use "入座中" only for boarding.
- 重現：Reproduced in node for fuelling, catering and the forward hold. Before ＋ in the leaving phase, both buttons work. After one ＋ the panel says "正在照這個數量做", less and more are both false, and a second press answers "地勤已經照 5,500 公斤在做，做完才能改". The guide text changes to "…加油入座中…"; I also saw "餐車入座中" and "前艙行李入座中". Cause: changeLoad() deletes `ended` while the old visit is still there, and isLoading() and atWork() read that flag. For these services it clears itself after the 90-150 s of leaving, and toCall() then asks again.

The boarding part is also confirmed. Ended early at 20 aboard, then ＋: wanted is 156 and the panel says it works on that number, while the visit shows 20／33. At the end aboard is 33, ended.boarding is true and toCall() has no boarding, so the increase is dropped until ＋ is pressed again. A ＋ during the final seating phase is not lost.

### The clearance (delivery) exchange can be played twice, and also while nobody is on board

- 位置：src/tower-logic.mjs:18
- 判定：屬實，minor
- 情形：momentAt() returns to 0 whenever AC power, ended.boarding or startClearance goes away, and the next rise plays the whole request and clearance again. This happens when:
(a) the passengers are called, cancelled and called again: it is first played at once with 0 on board;
(b) ＋ on the passengers and a second boarding;
(c) EXT PWR is switched off and on again after the clearance;
(d) "淨空並許可開車" comes first, then boarding.
After boarding is ended early it is played while people are still on the stairs. The manual says it comes once the passengers are seated.
- 建議：Remember that the clearance was given for this departure, and forget it only on a reset or a return to the stand. Do not let AC power or ended.boarding take it back. Ask for it only when no boarding visit is present and boarding was really done, or when the push-back begins.
- 重現：All cases reproduced with createTowerTalk() on the real simulator:
(a) call, cancel, call again: heard at pax=0 and again at 144.
(b) ＋ and a second boarding: at 144 and 156. This also happens when the user simply follows the guide after the ＋.
(c) EXT PWR off and on without other AC power: twice at 144.
(d) clearance first, then boarding: at 0 and 144.
Ended early: at pax=20 with boarding still active, and again at 33 after ＋.
Cause: momentAt() falls back to 0 and next() treats the next rise as new.

Lowered to minor: the plain guide path plays it once (checked). (d) at 0 passengers is what the manual describes ("旅客坐好或停機位淨空後"). The exchange is an illustrative voice that changes no state. The early-end case does contradict the manual's "旅客坐好".

### The tower speaks to a hidden page: nobody hears it, and it is not said again

- 位置：src/tower.mjs:12
- 判定：屬實，should-fix
- 情形：Boarding takes about 13 minutes, so a desktop user looks at another tab. The page timer goes on in the background, boarding ends, and the tower begins. audio.mjs suspends the sound while the page is hidden, so the player reports "語音無法播放，改為僅顯示字幕" and runs the captions unseen. When the user comes back, the exchange is over or half over and silent, and it counts as played. The random exchanges check `visible:!document.hidden`; the tower does not.
- 建議：Count a hidden page as not free (free: visible && !player.playing && !inHurry), so that the due item waits. The clearance stays valid while parked.
- 重現：Followed the code path to its end. The setInterval in app.mjs calls timeControl.tick and sounds.tick without checking document.hidden, and the runner lets a parked aircraft catch up to 120 s per tick. tower.mjs only checks player.playing and inHurry. audio.mjs suspends its context when the page is hidden, and resume() refuses while it is hidden.

In node, the real createTower and createPlayer with a suspended audio context gave "語音無法播放，改為僅顯示字幕", then all four captions, then END tower-delivery completed. The next tick said nothing more, so it is used up. chatter.mjs does pass visible:!document.hidden, and app.mjs stops speech when the page is hidden, so this goes against what the page does elsewhere. Only desktop tabs are affected, because a phone freezes the page. The loss is one spoken exchange, but it is likely during a 13-minute boarding and the fix is one line. I read the other reviewer's hidden.log but did not repeat the browser run.

### The real number of passengers on board is shown nowhere; after an early end the panel still says 144

- 位置：src/ground-panel-logic.mjs:25
- 判定：屬實，should-fix
- 情形：The user ends boarding early with 33 on board. The ground panel still shows "旅客人數 … 144 人", the tablet shows "計畫人數 旅客 144", and the service row is back to its help text. Nothing says that 33 are on board; only the total weight changes. The same goes for bags. AGENTS.md forbids presenting a chosen target as the real state. The fuel row does show "油箱裡現有 …".
- 建議：As with fuel, write what is on board in the note: "機上 33 人，每位以 84 公斤計" and "已裝 113 件". Mark the chosen number as chosen.
- 重現：Confirmed in node. After ending early, aboard is 33, while amountStatus gives "144 人" with the note "每位以 84 公斤計，含手提行李", and the boarding row is back to its help text with "呼叫". A search shows `aboard` is read only in load-logic.mjs and state-save-logic.mjs, so no text shows it. countText() works only while a visit is active. The tablet row "計畫人數" uses wanted.passengers.

A further case: after a normal boarding, − is accepted and answers "旅客人數 → 132 人", and the panel shows 132 while 144 are aboard and still count for the weight.

In mitigation, the number stands between − and ＋ as a chooser and the tablet says 計畫, so it is missing information more than a plain false statement. This is at the low end of should-fix. After an untouched normal boarding the number is right.

### Stairs sent away while the passengers still wait: the departure bar says "旅客還沒有坐好" for ever, without a way on

- 位置：src/departure-logic.mjs:101
- 判定：屬實，minor
- 情形：With the guide off, the user calls the stairs and the passengers, then sends the stairs away before they dock. The boarding visit waits for stairs that nobody has called. The departure is refused with "旅客還沒有坐好" although everybody is still in the bus. The need has no control and does not say to call the stairs or cancel boarding. The same wrong sentence appears in the normal case from the call until the first passenger sets out.
- 建議：Choose the text by phase: before `active`, for example "旅客還沒有上機：請呼叫登機梯，或取消旅客登機". Use "還沒有坐好" only while leaving. Alternatively, cancel a boarding visit that is still waiting when the stairs are sent away.
- 重現：The bar text is confirmed. With everything else done, I called stairs and passengers again, sent the stairs away while they were arriving, and waited 10 minutes. departureView() then gives detail "旅客還沒有坐好", main null and need null. The same text appears right after the call.

"Without a way on" is not correct. In the same state the corner countdown shows "旅客登機 要你處理", with the reason "等待登機梯靠妥" in its list. The ground panel row shows "等待登機梯靠妥" with a working 取消 button, and the stairs can be called again. With the guide on, it asks for the stairs. So only the wording in the bar is unhelpful, after an unusual sequence.

### Passengers cancelled before anyone sets out: "旅客入座，組員清點人數" and "旅客都坐好了" with nobody on board

- 位置：src/ground-services.mjs:164
- 判定：屬實，minor
- 情形：The user calls the passengers with the stairs in place and cancels within the first ten seconds. The panel and the message line then report that the passengers take their seats, are counted and are all seated. The cabin is empty.
- 建議：When a visit is cancelled before `active`, remove it at once with "旅客登機：已取消", or use other texts when nothing came in.
- 重現：Reproduced in node by cancelling 4 s after the call. The messages in order are "旅客準備下接駁車", "旅客登機：到位後立刻離開", "旅客入座，組員清點人數", "旅客都坐好了", with aboard 0. The same happens when a visit that waits for the stairs is cancelled: the panel says "旅客入座，組員清點人數" and s.last ends as "旅客都坐好了" with 0 aboard. Cause: finishPhase() and sendAway() send a cancelled visit through the normal leaving phase and its texts. It is a wrong sentence on an uncommon path and changes nothing else.

### One more step of fuel or trolleys after the work brings the whole amount again, not the difference

- 位置：src/load-logic.mjs:105
- 判定：屬實，minor
- 情形：After 5,000 kg have been delivered, the user wants 500 more and presses ＋ once (5,500). The guide calls the truck again and it brings another 5,500 kg. For passengers and bags the same press brings only the 12 more. The same happens with trolleys: 4 done, ＋, and a full visit with 5 follows. Weight and take-off speeds follow the larger amount.
- 建議：Keep how much has been delivered for these two as well and let open() return the rest, or call the number "這一車加" and say so in the row and the manual.
- 重現：The behaviour is confirmed. The first visit adds 5,000 kg. After one ＋, toCall() lists fuelling, the new visit has amount 5,500 and the total added is 10,500 kg. A second catering visit has amount 5. In TASKS, open() for these two uses the full wanted number, while boarding and the holds subtract what is aboard.

Nothing shown is false: the row is called 加油量, the truck brings exactly that number, the progress counts to it, and the note shows "油箱裡現有 …". A smaller top-up is possible by pressing − first and calling the truck by hand. So this is an inconsistency with passengers and bags that can surprise the user, and the manual does not explain it.

### A damaged save with an amount on another service crashes every tick

- 位置：src/state-save-logic.mjs:127
- 判定：屬實，minor
- 情形：ARCHITECTURE says a save is never trusted and bad parts are dropped. The new `amount` is accepted for every service and up to 12,000 for each. With an amount on the stairs, the page throws at each step. With 9,000 on boarding, the panel counts towards 9,000 passengers. Saves written by the page itself are fine.
- 建議：In takeGround(), take an amount only for ids in TASKS and only up to LOADS[TASKS[id].load].most. Otherwise use 0, or drop the visit.
- 重現：Confirmed, but under narrower conditions than claimed. With stairs.amount = 5 in a save taken while the stairs are arriving, `dropped` is [] and runningProcedures() throws at once ("Cannot read properties of undefined (reading 'each')", ground-time-logic.mjs:11, through secondsLeft). advance() also throws on every tick once the stairs reach the active phase: 710 throws in 300 s. With stairs already settled, or the power cable at rest, nothing throws. boarding.amount = 9000 is accepted with dropped [] and the panel shows "旅客正在登機（12／9,000）". The cause is VISIT.amount, which allows up to LOADS.fuel.most for every service id. The page never writes such a save, so only a damaged or hand-edited one is affected.

### 看過、沒有問題的

Read: the whole src diff except passenger-body.mjs and passengers.mjs (I did not open these two), the new logic modules, ground-logic, departure-logic, speech-player, sounds, time-control, the added lines of the documents, and most of the test diff.

Run in node with the real rules (scripts in （本機）review3):
- The full guide from cold, then push-back to 3,000 ft, with usual, smallest and largest quantities. All finished. Masses at the end were 68.7, 51.7 and 78.5 t; V1/VR/V2 were 140/143/150, 121/124/130 and 150/153/160. Nobody on board at 45.7 and 48.1 t also finished.
- Each tower exchange was heard once on the plain path, never a permission before its stage. A second departure after returning to the stand also works; the clearance is not repeated there.
- 390 random runs: services in any order, called twice, cancelled; doors; quantities changed in the middle; ground power off and on; saves; jumps up to 200 s. Afterwards the guide always reached its end. The aircraft was never above 79 t, never had more on board than allowed, and always whole numbers.
- Saves during askPushback, askTaxi, askLineUp, askTakeoff and lineUp continue without repeating the request.
- Saves from before the change open. One taken half way through loading a hold ends with 31 of 62 bags, and the guide does not ask for the rest. This is small, so I did not list it.
- Closing the left front door under passengers, and push-back while boarding, are both refused. Sending the stairs away while people walk waits for them.
- A failed engine start (no bleed air, X BLEED shut) is recovered by the departure bar.

Unit tests run: tower, load, passengers, guide, waits, state-save: 77 passed.

Browser: two runs in the phone layout, one for the end of boarding and one for the hidden page. No page errors.

Tests changed: I found no real weakening. The engine-start checks left the guide tests because those steps left the guide. The start sequence is now driven through startEngines(), and departure-view.test.mjs still covers the shut cross-bleed.

NOT_RUN:
- the other unit tests and all of the project's browser tests
- a browser run of the locked ＋/− buttons (shown in node only)
- the look of the passengers and the bus from outside, and frame rate
- listening to the recordings, and checking the phraseology against ICAO
- 2x to 10x speed in the real page: only read in the code and simulated with a busy player
- a real phone

The local server I started is stopped, and no tracked file was changed.

## full-flow-user

### While calling the ground crews, the next marked service is out of sight although the strip says it is on this page

- 位置：src/app.mjs:73
- 判定：屬實，should-fix
- 情形：Phone, guide on, step 呼叫地勤, ground panel open. The user presses the marked rows one after the other without scrolling. After 前貨艙裝載 the next marked row 後貨艙裝載 is mostly cut off. After that, 加油 is completely outside the visible part: there is no blue frame anywhere in the panel, while the strip still says the button is on this page. The user has to guess that the panel must be scrolled, or press 帶我去 again although already there.
- 建議：Call bringNext() whenever the marked target changes while its page is open, also inside a `many` step.
- 重現：Reproduced with my own script (hit-testing points of the marked row, real taps, no automatic scrolling). 390x844 with the 3D cockpit ready: stairs, boarding and loadForward 100%, then loadAft 45%. If the panel is not scrolled further, fuelling is 0% visible, and catering is 0% too, so it happens three times in one step. 844x390: 35%, 0%, 0%. The strip says 「就在這一頁」 each time. The code path agrees: bringNext() is called only from goToStep() and onNext, and coach-logic.mjs:55 returns false inside a `many` step, so onNext never comes. Corrections: there is a cue, the 「往下還有」 mark at the lower edge, and pressing 帶我去 again brings the row to 100% each time, so nobody is stuck. It still hits every phone user on the main path of the guide. On main no guide step had service buttons that run off the page, so it is new with this change.

### The number of bags is locked before the user can have seen it, and the guide never says that amounts can be chosen

- 位置：src/ground-panel.mjs:40
- 判定：屬實，minor
- 情形：The user follows the guide in the ground panel. 行李件數 with its − and ＋ keys stands below the second hold, out of view. Pressing the marked 前貨艙裝載 already locks it. When the user scrolls down and meets the row for the first time, its keys are grey and a press answers 「行李件數：地勤已經照 144 件在做，做完才能改」. For fuel, 帶我去 scrolls only until the 加油 button is in view, so the amount below it stays hidden when the button is pressed.
- 建議：Put 行李件數 above or directly below 前貨艙裝載 (the first service that uses it), let bring() include the amount row of the service, and add half a sentence to the step, such as 「呼叫前可以先選數量」.
- 重現：The core is confirmed. In both orientations the bags row is 0% visible while loadForward is asked for, and it is 0% and already locked right after that press. The row stands below loadAft (LAST in ground-panel.mjs), but isLoading() locks it with either hold. None of the CALL_REASONS or step texts mentions amounts. The fuel part is overstated: after 帶我去 the fuel row is 60% visible upright and 50% in landscape before 加油 is pressed, not hidden. It is 0% only if the panel is not brought. I rate it lower because the preset of 144 works, the panel shows 「往下還有」, the refusal says why, and it can be undone. In node, cancelling loadForward freed the amount at once (before loadAft was called; after that both would have to be cancelled). It is an optional choice that is easy to miss, not a wrong state. Moving the row under the first hold is a cheap fix.

### With all crews at work the speed keys fall out of the countdown list, exactly when the user wants to shorten the wait

- 位置：styles.css:340
- 判定：屬實，minor
- 情形：The guide now has the user call six services, so with the inertial alignment seven things run at once, the longest about 15 minutes. The user opens the countdown to speed up time. In landscape only about 2.7 rows are visible: no speed keys, no hint text, no sign that the list scrolls. In portrait the keys ×1 to ×16 are cut in half at the lower edge.
- 建議：Let only the rows scroll and keep #timeSpeeds fixed at the lower edge of the list (position: sticky; bottom: 0, with a background).
- 重現：Reproduced with all seven procedures running (inertial, stairs, boarding, two holds, fuelling, catering). 844x390: list 193-372 px, 2.8 rows visible, speed keys 0%, 287 px to scroll. 390x844: all 7 rows visible, hint text 21%, speed keys 0%, and the list ends neatly after the last row, so nothing suggests more below. After scrolling the keys are 100% visible. I rate it lower because every row has its own 等到完成. On the first row, always in view, it switched to ×16 at once in my run, so the wait can be shortened without the keys. The landscape part is not new: the .wait-list rule is the same on origin/main, and with only two rows the speed keys are already just 16% visible. This change makes it the usual case and extends it to portrait.

### When boarding ends, the countdown says 「登機旅客已離開」, as if the passengers had left

- 位置：src/waits-logic.mjs:56
- 判定：屬實，should-fix
- 情形：The user waits for 旅客登機 with 等到完成. When all are seated, the green chip in the corner says 「登機旅客已離開」 (the boarding passengers have left), while the line right below it says 「旅客都坐好了。時間回到 ×1」. The two contradict each other at the end of the longest wait. Calling boarding and cancelling before anyone has come is also odd: with nobody on board the page says 「旅客入座，組員清點人數」 and 「旅客都坐好了」.
- 建議：For boarding return the text `done` (旅客都坐好了) in finishedText(), and leave out the seating and counting sentences when nobody has come in.
- 重現：Reproduced in node and in the browser. When boarding is done with 144 on board, finishedText() returns 「登機旅客已離開」 while s.last is 「旅客都坐好了」. In the browser the guide was waiting for boarding: the green chip said 「登機旅客已離開 跳到下一個」, the hidden status text for screen readers said the same, and the toast said 「旅客都坐好了。時間回到 ×1」. The toast went after about 3 s, and the false sentence stayed as the only message until the user pressed (still there at the end of my run, 27 s later). Cancel case confirmed too: cancelled 5 s after the call, it says 「旅客入座，組員清點人數」 and then 「旅客都坐好了」 with 0 aboard. I raise it from minor because it is a false statement about the aircraft at the end of the longest wait on the guide's main path, it stays on screen, and the fix is one line. ground-services.mjs already has `awaited` for the same wording problem elsewhere. The cancel case alone would be minor.

### After 準備離場 nothing is on the screen until the departure part has been downloaded

- 位置：src/departure.mjs:74
- 判定：屬實，minor
- 情形：At the end of the guide the strip says that 「開始後推」 comes next. The user presses 準備離場: the strip disappears and there is no bar, no button and no word about loading until the part `departure` has arrived. On a slow connection the user sits in front of an empty cockpit and looks for a button that was announced. Only a failed download is reported.
- 建議：Fetch the part already during the last steps of the guide or while the end strip is shown, or keep the strip until the bar is there.
- 重現：Reproduced by holding back the eight files of the part by 8 s each. After 準備離場 the strip is gone, and there is no departure bar, no countdown, no toast and no word about it for the whole observed time (over 13 s, screenshots show only the cockpit). The only text, 「機場與清晰圖片下載中」, came from my freshly loaded page and is about other files. Code: update() calls fetchPart() only when `!guide && ownPower(s)`, so not before the guide is over, and fetchPart() speaks only in its catch. Minor is right: the part is 8 files, 48 KB uncompressed, fetched in parallel, so on a normal connection the gap is short, a failure is reported and retried, and later visits usually have the files in the browser cache. The late fetch already existed on main, but there the last words did not announce 「開始後推」.

### 看過、沒有問題的

READ: the parts of the PR diff that concern guide, strip, ground panel, load choice, countdown, departure bar, tower and subtitles. Not the whole diff.

RUN in a real browser (Playwright, Chromium with software rendering, touch, 390x844 and 844x390), local server on 127.0.0.1, one browser at a time through browser-turn.py. Later parts of the guide were started from saved states, late stages with ?depart&panel=0&at=... No page errors in any run.

WORKED:
- Cold start in portrait, steps 1 to 5 with ring, grip keys and jump button. Resume screen in both sizes.
- Ground panel: the − and ＋ keys measure 48x48 px and are readable, the value and toast react, the locked state is explained.
- After the six calls the guide goes on with pumps, FCU altitude, APU, SIGNS and BEACON. In a node run of one save, the strip stayed hidden 471 s until the APU was asked for (alignment and loading, normal speed); meanwhile the countdown chip is what tells the user what is awaited.
- Passengers walk on the treads and queue at the foot of the stairs, none seen through the stairs. When the stairs are sent away during boarding, the stairs stay with the door open until the people are in; nobody floats. In a node run, clearing the stand in the middle of boarding lets those on the way in first, then closes the door.
- Waiting with 等到完成 at ×16 returns to ×1 at the end.
- End strip, 準備離場, 開始後推, push-back seen from inside and outside, brake and engine start after push-back, tug leaving, after-start items, taxi clearance, line-up with STROBE, take-off clearance with LAND L, LAND R and NOSE T.O, countdown and start of the roll: each asked item was marked, reachable and reacted.
- Tower: subtitles in Chinese and English with 「示意通話・合成語音」 and a speaker name, no overlap with bar, panel or status in the screenshots viewed. The volume sliders 總音量 and 塔台 are on the sound page.

UNCLEAR, not a finding: the 停止 key of the subtitle hid it at once in 3 of 4 runs. In the first run the subtitle was still there afterwards; not reproduced. It may be that the download notice above it disappeared and the subtitle moved up by 38 px just as it was tapped (the key was measured at y=49 and y=11 in different runs).

NOT CHECKED: a real phone; whether anything is audible, and whether moving the sliders silences the tower; the whole flow in one go in real time without saves or jumps; the end of the climb; manual taxi; night, rain and the high picture quality; tablet and desktop sizes; slow or lost network; unit tests were NOT_RUN. The machine was heavily loaded, so timings in seconds are only rough. The repository was not changed and my server was stopped.
