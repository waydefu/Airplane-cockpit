# Group FLOW, item 1: the order and the words of the departure
Worktree WORK/gf, branch claude/round1-flow, port 8181.
Background: round1/flow-table.html (row ids such as C2 are used here); research `git show origin/backup/notes:2026-12-25/roles/3-ramp.md` ch. 9–12, `1-pilots.md` M–Q, `5-airport-atc.md`.

Wrong order, to be put right:
1. C2/C5: the guide's 請求淨空 shuts door L1 and sends the stairs away about two minutes before the captain says 可以，請關艙門. Wanted: purser asks → the captain
   (the user) agrees → door → stairs. Whoever goes another way (calls clearance or the push-back at once, old saved states) must also get the words in the true order.
2. C3: the check around the engines and the permission to start happen at the stand, the engines are started in the push-back. The answer that the engines are
   clear belongs right before each start. Decide what remains at the stand (the walk round "all clear, vehicles gone" is real there) and what the guide says.
3. F5: when the aircraft has taxied away the headset person and the two wing watchers stand for ever. They watch it leave, then walk back towards the stand and are gone.
Missing, to be added:
4. E2/E3: before engine 2 and before engine 1: captain asks, headset person looks at that engine (points, number of fingers) and answers clear to start. What happens if the
   user starts at once without waiting must be sensible and never a dead end; engines started at other places keep working.
5. F3: after the pin and the thumb the captain answers with the taxi light; only then does the headset person go. Mind the rule that dazzling lights stay off while people are in front
   (lights-order-logic): find out how it is really done and choose the least contradictory way, mark it 示意 if it is ours.
6. G5: purser reports the cabin ready for take-off; without it no line-up. G8: "cabin crew, seats for take-off" on lining up.
7. G3, H4: ground tells to contact tower, tower tells to contact approach after lift-off; read back. No invented frequency presented as real: see how tower-calls.mjs treats that.
Small, if cheap: direction of the nose in the push-back approval, taxiway in the taxi clearance (only names from our own published chart data), "thrust set".

Voices: `node scripts/build-atc.mjs --set crew|tower --only …` with --python ../tts/venv/bin/python --voices ../tts/voices. Rebuild only new lines; assets' hashes, licence texts and notices
as the scripts and tests demand. Nobody can listen here: check length, level and speech recognition if the repository has a check, and say so.
Time compression, "等到完成", saving and reloading in the middle of every new step, quiet mode without voices: all must work. No talk over another voice.
Not in this item: walk-round, briefing, load sheet, safety demonstration, flight control check (next items).
