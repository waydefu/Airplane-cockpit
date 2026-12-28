# Group COCKPIT, item 1: choose where to begin; item 2: the buzz of the buttons
Worktree WORK/gc, branch claude/round1-start, port 8183. One commit series per item, item 1 first.
1. The start screen offers only 從冷艙開始 or going on where one stopped. Add a choice of the beginning: 冷艙 (stays the first), 登機完成, 準備後推, 跑道頭準備起飛.
   Every beginning is a true state of the simulation: reached by the rules (see depart-script-logic.mjs, which already makes such states for tests, and state-save-logic.mjs), consistent
   in all systems (fuel, IRS aligned, APU, doors, vehicles away or there, lights, checklists done, load, clock, tower and crew talk not repeating what is past), never a picture of one.
   The guide goes on from there. A saved flight is not lost without a question. Making the state must not freeze a phone: measure, and if it takes long, show something or ship a small prepared state
   that a test compares with the computed one. Loading of the aircraft and outside as before. Phone portrait 360 px first, landscape too; keep to the look of the start screen; large touch
   targets; no clutter: the main button stays what it is. Works from the settings' restart too if there is one.
   The group FLOW changes the departure stages at the same time: build the states by running the rules, not by listing stages, so that new steps are taken in.
2. Vibration: HAPTICS in feedback-logic.mjs are 8–24 ms and hardly felt on real phones. Make it 30–50 ms with a difference between a push button, a detent and a guarded or refused one,
   choice 關／輕／中／強 in the settings with a test buzz when chosen, the old on/off setting carried over. iPhone browsers have no web vibration: say so there instead of a dead choice.
   tests/feedback.test.mjs demands a total of at most 60 ms: keep it, or explain in the report why a pattern needs otherwise and leave the decision open; do not loosen it yourself.
Pictures of the start screen and the settings, before/after, phone portrait and landscape and desktop, under round1/cockpit/.
