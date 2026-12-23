# SPDX-License-Identifier: GPL-2.0-only
# lengths in metres, angles in degrees (0 = east, anticlockwise)
SKY = {
 "broken2": dict(seed=11, L=25600, ang=68, cover=.92, fine=.05, fine_lam=300, base_lam=1000,
   parts=[("turb", .75, 9000, 2.8), ("cells", .8, 560, 1.7), ("waves", .75, 950, 6)], fold=[(260, 4000), (35, 600)],
   z0=2700, H=230, gamma=.8, base=45, sigma=.014, erode=.45, soft=.6, aper=.35),
 "few": dict(seed=66, L=25600, ang=30, cover=.075, fine=.07, fine_lam=260, base_lam=900,
   parts=[("turb", 1., 7000, 1.5), ("cells", 1.0, 700, 1.3), ("waves", .2, 2200, 4)], fold=[(170, 3000), (40, 500)],
   z0=760, H=430, gamma=.55, base=10, sigma=.025, erode=.45, soft=.40, aper=.16, end=26),
 # thin and high, only for how it shines round the sun; its picture comes from thin.py
 "cirrus": dict(seed=31, L=25600, ang=35, cover=.62, fine=.10, fine_lam=900, base_lam=2500,
   parts=[("turb", 1., 12000, 5), ("waves", .3, 1500, 9, 65), ("turb", .5, 1500, 9)], fold=[(260, 7000), (30, 1500)],
   z0=7600, H=420, gamma=1.6, base=60, sigma=.0013, erode=.5, soft=.9, aper=.45),
 "scud": dict(seed=61, L=25600, ang=15, cover=.052, fine=.14, fine_lam=240, base_lam=700,
   parts=[("turb", 1., 6000, 1.6), ("cells", 1.0, 850, 1.8), ("waves", .2, 1700, 4)], fold=[(170, 3000), (45, 450)],
   z0=610, H=270, gamma=.62, base=18, sigma=.025, erode=.60, soft=.42, aper=.10, end=24),
 "grey": dict(seed=47, L=25600, ang=24, cover=.92, fine=.03, fine_lam=420, base_lam=2600,
   parts=[("turb", 1., 9000, 2.2), ("cells", .2, 1500, 2.4), ("waves", 1., 3500, 6)], fold=[(330, 5000), (50, 700)],
   z0=1500, H=430, gamma=.85, base=60, sigma=.010, erode=.38, soft=.8, aper=.22),
 "fair": dict(seed=52, L=25600, ang=30, cover=.22, fine=.06, fine_lam=330, base_lam=900,
   parts=[("turb", 1., 6000, 1.5), ("cells", .8, 1500, 1.4), ("waves", .25, 2200, 5)], fold=[(260, 3000), (45, 600)],
   z0=1500, H=520, gamma=.75, base=35, sigma=.018, erode=.48, soft=.45, aper=.30, end=30),
}
