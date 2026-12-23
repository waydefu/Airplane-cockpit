# Why the outside costs so much on the baseline phone, and what to try

Phone numbers come only from phone/adreno-740.txt. Everything else was counted here (software drawing, no speed).
"Estimate" means my guess in ms; only the phone can confirm it. Working files: lighter/.

## 1. Where the milliseconds are (arithmetic on the phone's own numbers, level 中)

| part, beyond the stand-in | 1828x822 | 2285x1027 (1.56x pixels) | grows with pixels | fixed |
|---|---|---|---|---|
| city | 4.8 | 5.8 | 1.8 | 3.0 |
| sky and clouds | 3.2 | 5.1 | 3.2 (all) | 0 |
| rain, wet ground, glass | 3.6 | 4.5 | 1.6 | 2.0 |
| everything | 12.1 | 16.5 | 7.8 | 4.3 |

- Allowed for the outside: 9 - 3.5 = 5.5 ms and 12 - 4.4 = 7.6 ms. So more than half must go, at both sizes.
- "Fixed" = vertices, target switches, CPU. The split is a two-point line: expect errors of 1 ms. The 2285 run of
  everything stuttered and was measured once.
- City 中/高/極高 = 4.8/6.2/11.0 ms at 267k/502k/1111k triangles: about 7 us per 1,000 triangles, so near 2 ms of 中.
- Rain with 8x more drops costs 1.2 ms more: the drops are cheap, the full-window layers are not.
- Sky 中 3.2, 高 16.5: cloud reads grow 7.3 M to 29.6 M and nothing else in the sky grows like that.

## 2. Counted for one picture (中, 1828x822, rain at 1,000 ft)

Shaded pixels: a real re-draw with depth test in drawing order. "Instr": Mesa's compiler for Adreno 740, both sides of
each branch counted, loops once, so an upper bound (except march, which loops: use its reads). It is not Qualcomm's compiler.

| draw | shaded k | with helper pixels k | instr | M instr | M reads | k triangles | M vertex instr |
|---|---|---|---|---|---|---|---|
| glass (pane, drops, film) | 1056 | 1056 | 1066 | 1126 | 12.3 | 0 | 0 |
| houses, main picture | 226 | 369 | 2120 | 783 | 0.9 | 98 | 41 |
| sky backdrop | 741 | 741 | 946 | 701 | 3.7 | 0 | 0 |
| rain veil | 1057 | 1057 | 414 | 438 | 5.3 | 0 | 0 |
| land | 229 | 229 | 1621 | 372 | 2.0 | 106 | 11 |
| cloud layer over the picture | 1503 | 1503 | 192 | 289 | 1.5 | 0 | 0 |
| small + mirror pictures (457x206 each) | 233 | 322 | - | 394 | 1.0 | 190 | 40 |
| cloud keep 914x412 | 377 | 377 | 251 | 95 | 2.5 | 0 | 0 |
| cloud march 457x206 | 94 | 94 | 918+ | 86+ | 7.3 | 0 | 0 |
| cars (bodies) | 0.1 | 0.1 | 553 | 0 | 0 | 54 | 43 |
| lamps, beams, roads, trees, drops | 61 | 90 | - | 18 | 0 | 89 | 7 |
| stand-in cockpit | 446 | 446 | 251 | 112 | 2.7 | 313 | 20 |

- Overdraw: 3.5 layers per canvas pixel. The solid things hardly overdraw (houses 1.25x); the layers do:
  sky or city, then cloud, then veil, then glass. Those four full-window layers are 58% of all pixel instructions.
- Precision: highp everywhere. Blending: cloud, veil, glass, lamps on a 4-sample canvas.
- Discard: cloud (597k of 1503k thrown away), veil, lamps, roads, trees, apron ground. Depth from the shader: cloud.
- Targets per picture: march (0.75 MB), keep (3 MB), water map 1152x538 (2.5 MB), small, mirror, canvas. March and keep are
  neither cleared nor invalidated, so old content is loaded for nothing. The small picture stores a depth nobody reads.
- Uploads: 12 KB per picture. Not an owner.
- Other scenes: stand in rain 5.0 G instr (houses 182k triangles; a separate count on the CPU: 56% under 1 pixel), dusk stand 4.4 G,
  inside cloud 2.7 G, 1,000 ft rain 4.4 G. In dry dusk the glass layer still shades all 1,056k pixels, 6.3 M reads.

## 3. What the makers say, and what we do

Qualcomm (docs.qualcomm.com, "Mobile best practices", 80-78185-2):
- A shader that writes depth turns off early rejection and LRZ for that draw; discard stops LRZ writes. Cloud layer: both.
- A triangle should shade at least 4 pixels. Houses at 1,000 ft: 29% of those in view are below; at the stand 72%.
- mediump can "deliver twice the performance"; 2-sample AA is "likely to be practically free"; keep render passes few; few reads in
  vertex shaders (houses 1, cars 3 per vertex); clear or invalidate targets.
Imagination (docs.imgtec.com): below 32 pixels per triangle rasterising loses efficiency; march rays in a smaller buffer;
4 samples "noticeably impact performance", 2 "virtually free"; blending on 4-sample edges is dear. (Another chip family, same direction.)
Arm's pages did not open; nothing is quoted from them.

## 4. Likely owners per part

**City (4.8).** (a) Vertices: 142 M vertex instr outside the stand-in; the 9,000 cars take 43 M for 89 visible pixels;
60% of the houses sent lie outside the picture (1,024 m tiles); houses and land are drawn again for the small picture.
(b) The 2,120-instruction house shader at every distance; triangles this small add 63% helper pixels.
**Sky (3.2).** (a) March 94k pixels x 77 reads, though an 86% closed sheet hides most of it. (b) Backdrop, 946 instr on 741k
pixels. (c) The cloud layer covers all 1,503k pixels, cockpit included, because it switches on 150 m below the cloud base.
**Rain (3.6).** (a) Glass 1,066 instr and 11.7 reads per pixel, drops or not. (b) Veil, another full window.
(c) Fixed 2 ms: small, mirror and water targets. (d) Apron ground: the whole ground disc is drawn, then discarded.

## 5. What to try, in this order

**1. Clouds a quarter side, no cloud layer below the base.** Estimate -1.5 to -2.5 ms. Risk: very low.
 March and keep at .25 side (24k pixels instead of 94k, 1.7 M reads). Layer only when the eye is above the base.
 Skip the march under a closed sheet. Then renew a quarter of the pixels per picture, and clear or invalidate both targets.
 Tried here: .25 side changes no pixel by more than 13 of 255 in rain or inside cloud; layer off, no more than 4.
 Still pictures only: watch for crawling while turning. The quarter renewal is not tried.
 Pairs: 1a side .5 / .25; 1b layer on / off; 1c quarter renewal off / on (scene: inside cloud).

**2. Outside in its own target at .75 side with 2 samples; cockpit and glass stay at full size.** Estimate -3 to -4 ms.
 Risk: medium (distant lamps and windows softer; keep lamps at least 1.5 target pixels wide).
 .56 of the pixels for city, sky and veil. The glass reads this target for its bent light, so the small picture (62k house and
 84k land triangles) disappears, and the glass becomes one opaque layer instead of a blended one.
 Gain: 7.8 x .44 = 3.4 ms by the phone's two sizes, less because the glass stays full size, more from the small picture.
 Pairs: 2a side 1 / .75; 2b 4 / 2 samples; 2c small picture / outside target for the bent light. Not tried here.

**3. Send only what can be seen.** Estimate -1 to -2 ms. Risk: none if the limits are right.
 Cars: bodies only for streets within about 600 m, lamps for the rest. Houses: 256 m tiles against the picture outline, near
 to far. Apron: only its own patch. Mirror picture only when wet ground is in view, and then every second picture.
 About 75 M (estimate) of the 142 M vertex instructions go, before the small picture goes too.
 Tried here: small and mirror on alternate pictures, no pixel off by more than 16 after 12 pictures of level flight.
 Pairs: 3a cars all / near; 3b tiles 1,024 / 256 m; 3c mirror every / every second picture (scene: stand in rain).

**4. One rain layer.** Estimate -0.7 to -1.5 ms. Risk: low.
 Veil and glass in one shader: one sky look-up and one film curve instead of two or three. Dry panes take a short shader
 (reflection only). Water map half size, every second picture; one reflection for all wet ground.
 Pairs: 4a two layers / one; 4b water map full / half and alternate; 4c dry scene, long / short glass.

**5. Far houses short, far blocks merged.** Estimate -0.5 to -1.5 ms. Risk: highest of the five.
 A shader of about 580 instr instead of 2,120, and beyond 3 km one mesh per 128 m block (605 blocks).
 Tried here from 1,500 m: NOT good enough. Windows turn into grey and brown tiles and the coloured signs vanish (0.8% of the
 pixels differ by more than 24). Next try: from 3 km, lit windows as fine points of the right average, signs kept.
 Pairs: 5a long / short from 3 km; 5b single houses / merged blocks.

Not worth it: mediump by changing the default (land 1,621 to 1,686 instr, more conversions: do it by hand in the glass only);
a cheaper film curve (no fewer instructions); a depth-first pass for houses (only 1.25x overdraw, and twice the vertices).

## 6. Does it add up?

Not simply, because change 2 shrinks what 1 and 4 leave. My sum at 1828: pixels 7.8 - 3 = 4.8, x .6 = 2.9; fixed 4.3 - 1.8 =
2.5; total 5.4 against 5.5 allowed. At 2285: 2.9 x 1.56 + 2.5 = 7.0 against 7.6. It can fit, without reserve and
without 5. If pair 2a gives less than 2.5 ms, the target is missed; then side .67 is the next step, not fewer houses.

## 7. How the page proves it

- Each pair: same scene, start second and size; A B A B A B, three bursts each, smallest counts. Show A, B, difference.
- Trust a difference only if the A values agree within 0.3 ms and it is larger than 0.3 ms; otherwise print 分不出.
- Even number of pictures per burst, because some changes work on alternate pictures. Both sizes.
- The burst also stores and resolves a 4-sample picture (about 24 MB). That cancels in a pair, except in 2a and 2b: there
  also run the normal loop and compare the pictures per second.
- Pair 0, first of all: everything outside with a scissor of 8x8 pixels / normal. It gives the fixed cost directly
  and replaces the two-point guess in section 1. If fixed is below 3 ms, move change 3 after 4.
- For the eye: hold a button to swap A and B on a still picture; for 1c, 2a and 5a also while turning the head.
