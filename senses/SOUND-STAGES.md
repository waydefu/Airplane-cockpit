# Sound from the stand to the gate, stage by stage (2026-12-23, research only, no code changed)
Marks: **[P]** published, page or file opened · **[S]** seen only in a search summary · **[C]** computed (`senses/work/sound-calc`) · **[M]** measured on our own sound · **示意** own choice, no public source. Nobody here can hear: every number is a level or a rule, not "sounds right".
"Now" = `lanes/sound` 3beaaa3. FD flight deck, CW cabin over the wing, ON outside near (25 m), OF outside far (450 m, where take-off noise is certified). dB = dB(A).
## 0. Findings
1. **Take-off thrust sounds exactly like idle [C].** `engineLayers()` clamps N1 and N2 at idle: at N1 20, 35, 50, 76 and 84 % all layers give level 1, rate 1. This is the first thing to repair; everything heard from taxi to landing hangs on it.
2. **No sound knows that the aircraft moves:** no wind of speed, wheels, joints, gear, spoilers, brakes, reverse, touchdown. The apron noise and weather wind would go on unchanged at 3,000 ft.
3. **There is no cabin ear** (places are only `inside`, `outside`), and `state.motion` ends with the climb: from "descent" on, the input is missing as well as the sound.
4. **The ground part is already right:** our idle engines add 0.6 dB(A) to the parked flight deck [M]; an A321 cabin measured 64 parked and 64 taxiing [P1].
5. **A wing that shakes cannot be heard.** Section 5 says what is heard instead.
6. **The room above our level is small:** parked with packs −23.1 LUFS, both idle −22.2 [M], voices about −21. The true step to take-off is +14 dB in the cabin [P1]. It must be compressed (section 3), and speech must lower the background further than today's fixed 6 dB.
7. All new layers can be synthesised: **0 KB** download, no recording needed. The +150 KB stay free.
8. **Trap when joining:** `audio-samples.mjs` imports `APU_SPOOL_DOWN_SECONDS`, which takeoff-b no longer exports: the sound module would not load. The APU start is 66 s there, not 8; its run-up must follow `s.apuN`, not a fixed schedule.
## 1. What is heard, and how loud (steady level in dB(A))
Only bold numbers are published measurements; the others are 示意, fitted to them. The FD column is computed from the laws in section 3 and set so that a flight averages about **74**, the only published A320 value [P2]. "Bed" = our target in LUFS for FD.

| # | Stage | FD | Bed | CW | ON / OF | Mainly heard: FD · CW · outside |
|---|---|---:|---:|---:|---|---|
| 1 | parked, APU, packs | 61 | −23 | **63–65** | ≤**80** at 20 m (limit of another type) [P3] / 45 | fans, air outlets · air, faint APU aft · APU at the tail, wind |
| 2 | engine start | 58–62 | −24 | 60–64 | 85 / 55 | packs stop, starter whine rises, dull light-off, packs return · same, clearer · whine, roar, fan tone |
| 3 | push-back | 62 | −23 | 64 | 85 / 55 | jerk through the nose gear, slow joints · PTU at the second start · tractor, idling engine |
| 4 | taxi straight 8 m/s | 62 | −23 | **62–65** | 85 / 55 | joints in pairs nose–main, soft rumble · joints below the feet · whistle ahead, rumble behind |
| 5, 8 | taxi turn 4 m/s; line-up | 62 | −23 | 64 | 85 / 55 | nose tyres scrub, steering hydraulics · tyres, creaking trim · tyres |
| 6, 7 | braking, holding | 62 | −23 | 64, single sounds **69** | 85 / 55 | short brake moan below 3 m/s, nose dips and settles · brakes below the floor · groan |
| 9 | thrust set | 68 | −20 | 78 | 105 / 73 (**86.1–86.4 EPNdB** [P4]) | engines rise to 50 %, wait, rise again; low roar · roar, hum of the fan shaft · roar behind, buzz ahead |
| 10 | roll 60 → 140 kt | 68 → 71 | −20 → −19 | 78 → 82 (max **83–85.5**) | passes / 73 | "**thumps at runway cracks and a steady low rumble**" [P5]; wheels rise, wind joins from about 110 kt · engines, wheels, rattling bins · Doppler, roar after it has passed |
| 11 | rejected take-off | 71 → 66 → 62 | −19 → −23 | 80 → 64, brakes to **87** | roar stops | engines fall away within 5 s, spoiler buffet, wheels, brakes; then very quiet |
| 12 | rotation | 71 | −19 | 82 | – | nose wheel rumble gone, main wheels go on · same, rumble thinner |
| 13 | lift-off | 71 → 73 | −18 | 81 | – | the rumble breaks off, struts knock out, wind on the open gear |
| 14 | gear up (10 s) | 73 → 70 | −18 → −19 | 83 → 79, single sounds **89** | – | doors open: rush; nose wheel runs down under the floor; locks: 3 thuds; doors shut: quieter [P6] · thuds below |
| 15 | flaps up | 71 | −19 | 79 | – | faint · drive hums, wind falls |
| 16 | climb, thrust reduced | 71 | −19 | **77–79** average | flyover **78–81 EPNdB** [P4] | engines step down, wind takes over with speed |
| 17 | cruise | 75–77 | −16 | **78–79**, window **82**, aisle **78** | – | hiss of the air over the nose, loudest phase on two older jets [P5] · broad rush |
| 18 | descent, idle | 73–76 | −17 | 75 | – | the same hiss without engines; speed brake: rumble |
| 19 | flaps and gear out | 70 | −19 | **76** average, max **82–85** | approach **92.2–92.3 EPNdB** at 120 m; tone at 1,710 Hz [P7] | gear drops: thud, then rush · flap drive, rush, rumble · rush of the airframe, tone |
| 20 | flare | 69 | −20 | 75 | – | engines go to idle, wind falls; height calls, RETARD |
| 21 | touchdown main | 72, impact | peak ≤ −8 dBFS | 85, impact | screech | low impact, trim rattles 0.5 s · impact below, chirp · tyre screech ≤0.3 s, smoke |
| 22 | touchdown nose | impact | peak ≤ −10 | 76 | – | second impact, **nearer** and brighter: it lies below the seats · weak, from ahead |
| 23 | spoilers | 69 | −20 | 80 | – | handle moves, deep buffet · clear rumble above the wing |
| 24 | reverse | 73 | −18 | 82 | **+7 to +13** against idle reverse, about 200 m aside, CFM ceo [P8] | roar from behind · harsh roar beside the window · as FD, forwards |
| 25 | braking to 30 kt | 69 → 62 | −20 → −23 | event **87** | – | wheels, brakes, antiskid pulses when wet |
| 26 | runway exit | 62 | −23 | **62–65** | 85 / 55 | as 5; flaps and spoilers go in |
| 27 | shut down | 58 | −25 | **58–59** | 80 → 0 | N2 whine falls about 45 s, fans remain; pumps, PTU · same · fan rattles to a stop |
## 2. For each stage: what drives it, dry and wet, how fast, and what we have
E exists · W wrong · M missing · **M+** its input in the state is missing too.

| # | Driven by | Wet | How fast | Now |
|---|---|---|---|---|
| 1 | AC, packs, `apuN`, gust | rain on the glass, constant | fans 2–3 s | E; W: APU schedule (trap above); wind does not follow the gust |
| 2 | N1, N2, `phase` | – | 53.5 s per engine | E, good |
| 3 | ground speed, `accel` | – | jerk .1 s | engines, PTU E; jerk, joints, tractor M |
| 4 | distance `way`, speed, N1 | hiss of water | break-away N1 35 % for seconds | M; engine W (stays at idle sound) |
| 5, 8 | `noseWheel` × speed | scrub nearly gone | .3 s | M |
| 6, 7 | `brakes`, speed <3 m/s | moan weaker | .2 s | M |
| 9 | N1, N2 | spray | our model 13.2 s to the set thrust [C]; a real A320 about 4 s from "engine noise increases" to "TOGA set" [P9] | **W** |
| 10 | ground speed, IAS, distance | +10 dB on roads, above 600 Hz [P10]; inside about +3 示意 | 60 kt after 21 s, 100 after 30, 140 after 40 [C] | **M** |
| 11 | N1, `spoilers`, `brakes` | longer, antiskid | N1 76 → 30 in 5 s [C]; spoilers 1.5 s | M |
| 12 | `compression[0]` | – | .3 s | M |
| 13 | `height`, `compression[1,2]` | spray ends | rumble gone in .15 s | M |
| 14 | `gear` 1 → 0 | – | 10 s | M |
| 15 | `flaps`, `slats` | – | 10–25 s | E inside; W outside: no direction, no distance |
| 16 | N1, IAS | rain grows with speed | cut-back .5 s | W |
| 17, 18 | IAS (Mach later) | rain hiss | slow | **M+** |
| 19 | `gear`, `flaps`, IAS | – | gear 16 s | **M+** (`flaps` E) |
| 20 | N1, height | – | 3 s | **M+**; calls M |
| 21, 22 | `verticalSpeed` at contact, wheel spin-up | no screech, splash instead | attack 5–10 ms, decay .3 s | **M+** |
| 23 | `spoilers` × IAS² | – | 1.5 s | M in the rejected take-off, **M+** on landing |
| 24 | reverser position × N1 | spray ahead | opens about 2 s 示意 | **M+** (`reverser` is always 0) |
| 25, 26 | `brakes`, speed | antiskid pulses | 10–20 s | **M+** |
| 27 | N1, N2, `ENG MASTER` | – | 40–47 s in the model | E |
## 3. The laws (one table, `flight-sounds-logic.mjs`, no three; dB unless said)
| Layer | Level | Spectrum | Source |
|---|---|---|---|
| fan tone | FD, CW: small; ON: +3 per doubling of N1 | `11.57·N1` Hz: 233 idle, 405 at 35 %, 879 at 76, 972 at 84; twice that weaker | shaft speed [P, engines.md], 18 blades |
| shaft hum | follows N1² | `.643·N1` Hz: 49 at 76 %, 54 at 84; phones need its multiples 150–500 Hz | computed; level 示意 |
| buzz-saw | 0 below N1 72, full at 88 %, mostly outside ahead and CW front rows | multiples of the shaft, uneven, 150–1,500 Hz | blades near the speed of sound (tip Mach .89 at 76 %, .99 at 84 [C]); strength 示意 |
| jet and core roar | `52 + 14·log(thrust share/idle share)` FD; CW +10; outside +25 | low-pass `200 + 12·N1` Hz | 示意, fits P1 and P2 |
| wind on the skin | FD: `73 + 50·log(IAS/250)` | falls gently from low to high [P5]; CW forward 1–4 kHz, middle 600–800, rear 250–500 Hz [P11, quoting another paper] | **fifth power of speed** [P12, abstract] |
| wheels | FD: `66 + 34·log(v/72 m/s)`, only with weight on wheels | dry 80–600 Hz; wet adds 600 Hz–4 kHz, wet slope 26 | road tyres: 34.4 dry, 25.9 wet [P10]; on aircraft 示意 |
| gear in the wind | FD: `66 + 60·log(IAS/140)`, doors +2 | broad 100–800 Hz | 示意 |
| nose gear tone | outside only, `126·log(v/70)`, >10 dB above the rest | 1,710 Hz at 60–78 m/s, does **not** rise with speed; one of two A320neo had none [P7] | published |
| flap and spoiler buffet | FD: spoilers `66 + 60·log(IAS/130)`, flaps full 65 at 135 kt; CW +8 | 25–200 Hz, slow uneven beats of 3–8 Hz | that it buffets [P6]; numbers 示意 |
| reverse | roar +6 at the same N1 | more 300–1,500 Hz | 示意, fits P8 |
| rain | grows with IAS, FD first | 1–4 kHz | 示意 |

**From the real level to ours (示意):** bed = `−23 + .45·(L − 62)` LUFS, never above −16. Parked and idle stay as approved; the step to take-off becomes 4–6 dB. The order of loudness stays true, the size of the steps not.
**Speech first:** pilots had 82–85 at the headset against 74 around them, 8–11 dB more [P2]. So while somebody speaks the bed goes to −29 LUFS at most: 6 dB lower when parked (as today), 9–10 in the roll, up to 13 in cruise. Warnings: 15–25 dB above the masked threshold [P5], first tone 20–30 dB above the noise is acceptable [P13]: put them above 1 kHz, where our bed is weak, at −12 LUFS, never lowered.
**Phones:** cabin noise has 14 dB (cruise) to 19 dB (take-off) more in dB(C) than in dB(A) (wide-bodies, mean of 14 and 167 segments [P14, C]): the power lies below what a phone plays. Every deep layer needs a partner at 300–1,000 Hz, else the take-off is silent on a phone.
## 4. Single events (counted by distance or by a value crossing a mark, never by a clock)
| Event | Rule | Numbers |
|---|---|---|
| joints | one hit per slab for the nose, one for the main gear 12.64 m behind; strength ×.7–1.3 by the number of the slab | ≤6.1 m [P15], real slabs at Songshan unknown; at 8 m/s 1.3 a second, main 1.6 s after the nose; above 25 m/s they melt into the rumble |
| where | taxiways and aprons concrete; runway mostly asphalt: **no regular joints there**, a few random cracks; Taitung mixed | airport publications, see `airport/AIRPORT.md`, `route/ROUTE.md` |
| runway centre lamps | faint, irregular, 示意: pilots may steer beside them | 30 m apart at Songshan: 2.5 a second at 75 m/s; Taitung has none |
| brakes, tow jerk, struts; gear | crossing of `brakes`, `accel`, `compression`; unlock, 3 locks (nose nearest), doors | at gear .98, .06–.02, 0; order 示意 |
| touchdown | impact 40–120 Hz + trim rattle; gain by sink rate, 0 at 0 | 1 m/s = −14 dBFS peak, 3 m/s = −8 |
| height calls, RETARD | 20 ft in a manual landing [S, investigation report]; own voice, never a copy of the real one | needs a landing first; none in the climb |
Same hits at every time factor, because they belong to the distance; at ×4 at most 5 a second are played. Pitch follows the real speed values, not the factor. Voices never faster.
## 5. The shaking wing: what is true
- A wing bends at about 1.1–1.5 Hz (`alive/WIND.md`). An ear begins near 20 Hz. **The bending makes no sound; do not add one.** The air inside is also quieter than one expects: the engines and the skin cover it.
- What is really heard at the same moment, and what we should play: buffet of flaps and spoilers (25–200 Hz), the rumble through the gear, impacts of the struts, and in the cabin creaking trim, bins and seats. On the flight deck, far ahead of the wing, mostly wheels, nose gear, wind and loose trim.
- Creaking: short noises of 300–2,000 Hz, probability from the **actual** wing and strut movement (`dy/dt`, `compression`), so eye and ear agree; CW full, FD −12 dB, outside none. At most 3 a second; nothing below a wing speed of .05 m/s (示意).
- Reduced motion switches the picture off, not the sound. Practice mode: keep the bed, leave the creaking out, so that nothing sounds like a fault.
## 6. What to build, in this order (each alone, 0 KB)
| # | Work | Check in node |
|---|---|---|
| 1 | engine layers above idle: jet, shaft hum, buzz; no clamp; APU by `apuN` | level and pitch rise from 20 to 88 % without a step; at ≤ idle **bit for bit as approved** |
| 2 | wind of speed; apron and weather wind fade with height and speed, gone at 300 m | fifth power: +15 dB per doubling before compression |
| 3 | wheels, joints, lamps, wet | gone within .15 s after lift-off; same list of hits at 30, 60, 144 pictures and ×1–×16 |
| 4 | bed law, speech depth by loudness | bed ≤ −29 LUFS under speech in all 27 stages; loudest peak < −.4 dBFS |
| 5 | gear, flaps, spoilers, brakes, rejected take-off | every value of `airframe` has a sound that ends |
| 6 | cabin ear (third place: own row of levels per loop), creaking | CW follows table 1 within 2 dB before compression |
| 7 | outside while moving: gear, wheels, flaps as sources; delay `d/343` s and Doppler for a standing ear | pitch 1.28 → .82 at 75 m/s |
| 8 | descent to shut-down | after a landing exists: needs reverser, sink rate, wheel spin |
- **Feeding:** today the sound is told the state every .25 s and fades over .3 s. Moving needs 10 times a second with `setTargetAtTime`, and hits placed ahead on the audio clock (`now + distance to the next joint / speed`); 4 a second would blur a touchdown.
- The haze group should use the same thrust share (idle .06, 35 % .11, 76 % .78, 84 % 1.0 [C]) so that roar and haze grow together. Correction for `takeoff/PLAN.md` section 4: wind is `(IAS/140)²` there. Better amplitude `(IAS/250)^2.5`: at 140 kt the wheels and engines cover the wind, it takes over in the climb.
- On a phone, by ear, by the owner: take-off roll, speech during the roll, joints (annoying after five minutes of taxi?), touchdown. Not measured: cost of about 10 more voices on a phone.
## 7. Sources (facts only; files in `senses/work/sound-sources`, no sound taken, first 8 digits of SHA-256)
P1 Ozcan, Nemlioglu 2006, two A321, seat 26A, jcaa.caa-aca.ca article 1854 (5b9b0298) · P2 Lower, Bagshaw, Internoise 96, whole flights, one A320-111 (c076f119) · P3 Embraer 170 airport planning manual 6.2.2: another type, a limit, no measurement; for the A320 nothing found, the Airbus planning document has no noise levels · P4 EASA TCDSN A.064.3 issue 28, A320-251N, 70–79 t (aa653410); 73 dB(A) = EPNdB −13, rule of thumb · P5 Patterson, CAA Paper 82017: BAC 1-11 and 727, engines at the tail (9f35d9f3) · P6 airlineratings.com "What are all those noises after take off", popular text · P7 TU Delft, AIAA 2024-3398 (a0500ec4) · P8 CAA ERCD Report 1007: A320 +13 (6 and 2 landings), A319 +7 (710caaab) · P9 NTSB AAR-10/03, transcript 15:25:06–15:25:10 (80 kt after 14 s, V1 27, thrust reduced 56; fe9e1733) · P10 TRL LR601, lorry and car tyres: wet +8 to +15, one study no change (b35733f4) · P11 HAW Hamburg U-025 · P12 Corcos, Liepmann, NACA TM 1420, abstract only · P13 FAA AC 25.1322-1 appendix 2 (d58f98b6) · P14 PMC9074885 · P15 FAA AC 150/5320-6G table 3-7 (95f896e8).
**Not found:** level of a flight deck of the A320neo by stage; any spectrum of the LEAP inside; sound of aircraft wheels inside; level of spoiler or flap buffet; A320 APU level. All such numbers stay 示意 on the page and in the code.
