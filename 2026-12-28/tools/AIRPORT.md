# Group AIRPORT, item 1: the white ground; then ground and markings, as a sample
Worktree WORK/gb, branch claude/round1-apron, port 8182.
1. In eight day pictures of the apron (../ga/look.png, made with ../ga/stage.mjs) two had blank white ground. Find out why: still loading (then what does a player on a slow
   net see, and for how long?), a wrong exposure, a missing texture, or our picture tool. Reproduce first. If players can see it, fix it with a failing test first; if not, say so with proof.
2. Then the apron around stand 88 and the taxiway next to it. Level the user agreed to: "走近看不假": concrete slabs with joints and slight differences, patches, oil and fuel spots
   where aircraft and vehicles really stand, tyre marks along the lines, worn paint of the markings, wet ground still right. No repeating pattern visible from the captain's seat, the
   outside views and the wing. Published facts only for positions (REFERENCES); the colours measured there (section on Sentinel-2 reflectance) stay the mean.
   See what ground-grain*, pavement*, ground-wet and textures already do and improve that; no second system beside it.
   Limits: at most +150 KB download, no more than 2 draw calls, frame cost measured before/after in the way the repository measures it (software rendering: ratios only).
   This is a SAMPLE for the user: stop after stand 88 and its surroundings, and make before/after pictures (same camera, day, dusk, night, rain; captain's seat, wing, terminal
   view, one from eye height on the apron), side by side in one or two image files under round1/airport/.
Report before going on to the terminal, trees or signs.

Later item (not now, after the sample and the terminal): real buildings of Taipei as outlines + heights raised on the GPU, windows and lit rooms computed,
most important first. Data only from data.gov.tw 151936 (Open Government Data License); nothing from OpenStreetMap or Overture. Method studied from a public
project, own code. Sample first: the quarter seen after take-off from runway 10.
