# SPDX-License-Identifier: GPL-2.0-only
# lengths in metres, angles in degrees (0 = east, anticlockwise)
SKY = {
 "broken2": dict(seed=11, L=25600, ang=68, cover=.67, fine=.09, fine_lam=300, base_lam=1000,
   parts=[("turb", 1., 9000, 2.8), ("cells", .75, 800, 1.7), ("waves", .55, 1500, 7)], fold=[(260, 4000), (35, 600)],
   z0=2700, H=400, gamma=.8, base=70, sigma=.022, erode=.52, soft=.36, aper=.35),
 "few": dict(seed=23, L=25600, ang=30, cover=.115, fine=.12, fine_lam=260, base_lam=900,
   parts=[("turb", 1., 7000, 1.5), ("cells", 1.0, 1150, 1.3), ("waves", .2, 2200, 4)], fold=[(170, 3000), (40, 500)],
   z0=760, H=430, gamma=.62, base=16, sigma=.040, erode=.62, soft=.26, aper=.16, end=26),
 # thin and high, only for how it shines round the sun; its picture comes from thin.py
 "cirrus": dict(seed=31, L=25600, ang=35, cover=.62, fine=.10, fine_lam=900, base_lam=2500,
   parts=[("turb", 1., 12000, 5), ("waves", .3, 1500, 9, 65), ("turb", .5, 1500, 9)], fold=[(260, 7000), (30, 1500)],
   z0=7600, H=420, gamma=1.6, base=60, sigma=.0013, erode=.5, soft=.9, aper=.45),
 "scud": dict(seed=61, L=25600, ang=15, cover=.052, fine=.14, fine_lam=240, base_lam=700,
   parts=[("turb", 1., 6000, 1.6), ("cells", 1.0, 850, 1.8), ("waves", .2, 1700, 4)], fold=[(170, 3000), (45, 450)],
   z0=610, H=270, gamma=.62, base=22, sigma=.040, erode=.66, soft=.28, aper=.10, end=24),
 "grey": dict(seed=47, L=25600, ang=24, cover=.92, fine=.10, fine_lam=420, base_lam=1500,
   parts=[("turb", 1., 8000, 2.2), ("cells", .7, 1500, 2.4), ("waves", .8, 2100, 7)], fold=[(330, 5000), (50, 700)],
   z0=1500, H=430, gamma=.85, base=60, sigma=.018, erode=.5, soft=.45, aper=.22),
 "fair": dict(seed=17, L=25600, ang=30, cover=.22, fine=.10, fine_lam=330, base_lam=900,
   parts=[("turb", 1., 6000, 1.5), ("cells", .8, 1500, 1.4), ("waves", .25, 2200, 5)], fold=[(260, 3000), (45, 600)],
   z0=1500, H=520, gamma=.75, base=35, sigma=.030, erode=.55, soft=.30, aper=.30, end=30),
}
