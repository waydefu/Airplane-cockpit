# Cloud references: what real clouds have and ours lack  (INTERIM, 23 December; numbers follow)
Interim notes, by eye so far; pictures in sky/refwork/cand (NASA, Commons), being measured.
- Overcast by day (real): nearly one grey, wide soft folds and bands running together at the horizon, differences of a few percent; ours has strong small light/dark grains and hard dark blots.
- Cirrus (real): soft veil with threads INSIDE it, threads leave one spine and fan out, widths vary, most of the sky empty; ours: equal white parallel strands with blue between.
- Tops from 100-1,000 m (real): cauliflower heads one behind the other, soft grey-blue shade in the gaps, haze between them; ours: one waxy skin, burnt white, speckled rim.
- Cheap near clouds, sources: Schneider 2023 (Nubis3): clouds nearer than 200 m drawn at 480x270, whole 2.1 ms on a PS5; Harris 2002: pictures of clouds redrawn at a quarter of the size when the eye is inside; 80.lv article: 64 steps at 320x180 ran at 60 frames on an Adreno 540.
## Interim numbers (15:00 UTC; tool refwork/num.py, cases1-out.json; ours_t.py for our own layers)
- Overcast: strength of forms .6-1.6 deg (rms of lightness): real .003-.007 (10 photos), ours .017 = 3-4 times too strong. Width of forms at 10-22 deg: real 3-14 deg, ours 2. Real sky gets DARKER downwards (lightness .84-.92 at 35 deg, .67-.75 at 5 deg); ours is flat (.78, .80). Real is faintly blue (chroma .01-.028), ours .002.
- Cirrus: real blue between has lightness .42-.60, ours .69-.75 (too pale). Our cirrus.npy covers 57 % of the dome with opacity over .05; real "clear" photos 3-20 %.
- Opacity of our layers (dome, share of the cloud that lets under 5 % through): few 54 %, scattered 52, broken 61, grey 58. ISCCP table (NASA GISS, Dcloudtypes.gif): cumulus, altocumulus and cirrus have an optical thickness UNDER 3.6, stratocumulus and altostratus 3.6-23. Ours: sigma x H = broken .022x400 = 8.8, few .040x430 = 17, scud 10.8.
- Too near: wavelength of our cells / height of the base = few 1150/760 m (74 deg overhead), scattered 1065/1067 (53), grey 760/760 (53), broken 800/3050 (15; WMO says altocumulus elements 1-5 deg above 30 deg elevation).
