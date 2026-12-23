# SPDX-License-Identifier: GPL-2.0-only
"""Every sky of the page: which slow drawing it is made from and how it is developed, by the height of the sun.
Numbers between two heights are blended. hole: the open sky darker; grey: less blue in the shaded clouds; key: brightness."""
import numpy as np
SIZE = (4096, 1024)
FIELDS = {
 # clear by day: small cumulus and a thin high veil
 'fair': dict(deck=1.75, dome='F38', closed=.8, light=dict(side=('F8', 8, (3072, 768)), high=('F38', 38, SIZE)), split=15, haze=.16, under=.92, veil=.55,
   heights=[1.5, 3, 5.5, 8.5, 13, 20, 30, 45, 62, 85],
   look={1.5: dict(key=.21, gamma=1.40, film=.8, flat=.5, punch=1.2, hole=.9, holeflat=.35, grey=.2, sat=.95, wb=(1.07, .965, 1.08)),
         8.5: dict(key=.25, gamma=1.40, film=.7, flat=.70, punch=1.25, hole=.8, holeflat=.62, grey=.35, sat=.86, wb=(1.055, .98, 1.05)),
         38: dict(key=.32, gamma=1.40, film=.5, flat=.60, punch=1.35, hole=.72, holeflat=.5, grey=.4, sat=1.12, wb=(1.03, 1, .95)),
         85: dict(key=.34, gamma=1.40, film=.5, flat=.60, punch=1.35, hole=.72, holeflat=.5, grey=.4, sat=1.12, wb=(1.03, 1, .95))}),
 # broken stratocumulus by day
 'broken': dict(deck=2.8, dome='B2', closed=.5, light=dict(side=('B8', 8, (3072, 768)), high=('B2', 38, SIZE)), split=15, haze=.18, under=.7, veil=.7,
   heights=[1.5, 3, 5.5, 8.5, 13, 20, 30, 45, 62, 85],
   look={1.5: dict(key=.19, gamma=1.45, film=.8, flat=.5, punch=1.2, hole=.9, holeflat=.35, grey=.25, sat=.95, wb=(1.07, .965, 1.08)),
         8.5: dict(key=.26, gamma=1.42, film=.7, flat=.72, punch=1.3, hole=.8, holeflat=.62, grey=.4, sat=.84, wb=(1.055, .98, 1.05)),
         38: dict(key=.32, gamma=1.40, film=.5, flat=.62, punch=1.45, hole=.7, holeflat=.5, grey=.4, wb=(1.03, 1, .95)),
         85: dict(key=.32, gamma=1.40, film=.5, flat=.62, punch=1.45, hole=.7, holeflat=.5, grey=.4, wb=(1.03, 1, .95))}),
 # closed layer: cloudy, rain, above the fog
 'closed': dict(deck=1.7, dome='C38', closed=.9, light=dict(high=('C38', 38, SIZE)), split=-99, haze=.30, under=.45, veil=0,
   heights=[-12, -8, -5, -3, -1.2, 0, 1.3, 3, 5.5, 8.5, 13, 20, 30, 45, 62, 85],
   look={-8: dict(key=.045, gamma=1.25, film=.5, flat=.95, punch=1.3, hole=.8, grey=.72, sat=1.0, wb=(1.02, .98, 1.03)),
         -1.2: dict(key=.13, gamma=1.30, film=.5, flat=.93, punch=1.3, hole=.8, grey=.68, sat=1.1, wb=(1.03, .985, 1.02)),
         3: dict(key=.33, gamma=1.30, film=.5, flat=.95, punch=1.35, hole=.7, grey=.72, sat=.9, wb=(1.02, 1, .98)),
         38: dict(key=.52, gamma=1.30, film=.5, flat=.96, punch=1.4, hole=.6, grey=.8, wb=(1.01, 1, .98)),
         85: dict(key=.52, gamma=1.30, film=.5, flat=.96, punch=1.4, hole=.6, grey=.8, wb=(1.01, 1, .98))}),
 # broken field lit from below
'burning': dict(deck=3.5, dome='E', light=dict(under=('E', -1, SIZE)), split=-99, haze=.18, under=1, veil=.5,
   heights=[-12, -8, -6, -4.6, -3.4, -2.6, -1.9, -1.4, -1, -.5, 0, .6, 1.3, 2.2, 3.4],
   look={-8: dict(key=.050, gamma=1.30, film=.5, flat=.4, punch=1.2, sat=1.1, fillin=1.2, wb=(1.22, .90, 1.05)),
         -4.6: dict(key=.105, gamma=1.40, film=.6, flat=.4, punch=1.2, sat=1.05, fillin=1.2, grey=.25, wb=(1.30, .88, 1.05)),
         -2.6: dict(key=.145, gamma=1.60, film=.85, flat=.42, punch=1.2, sat=1.2, sunmore=2.2, grey=.25, highmax=2.2, wb=(1.18, .91, 1.05)),
         -1: dict(key=.16, gamma=1.75, film=1., flat=.45, punch=1.2, sat=1.4, sunmore=1.75, highmax=2.2, wb=(1.05, .97, 1.02)),
         0: dict(key=.18, gamma=1.72, film=.95, flat=.52, punch=1.2, sat=1.16, sunmore=1.4, highmax=2.2, wb=(1.04, .97, 1.04)),
         1.3: dict(key=.20, gamma=1.62, film=.85, flat=.62, punch=1.2, sat=.98, sunmore=1.3, highmax=2., holeflat=.35, wb=(1.05, .97, 1.08)),
         3.4: dict(key=.23, gamma=1.52, film=.7, flat=.72, punch=1.2, sat=.80, sunmore=1.2, highmax=1.8, holeflat=.55, wb=(1.05, .97, 1.10))}),
 # layers with blue holes: the evening of a clear day
 'layers': dict(deck=4.0, dome='Y', light=dict(under=('Y', -1, SIZE)), split=-99, haze=.18, under=1, veil=.5,
   heights=[-4.6, -3.4, -2.6, -1.9, -1.3, -.6, 0, .6, 1.3, 2.2, 3.4],
   look={-4.6: dict(key=.12, gamma=1.3, film=.55, flat=.42, punch=1.1, sat=1.2, sunmore=1.5, fillin=1.2, wb=(1.28, .88, 1.08)),
         -2.6: dict(key=.17, gamma=1.36, film=.7, flat=.46, punch=1.1, sat=1.32, sunmore=2.2, grey=.15, wb=(1.18, .91, 1.06)),
         -1.3: dict(key=.21, gamma=1.45, film=.85, flat=.5, punch=1.1, sat=1.4, sunmore=2.1, wb=(1.09, .94, 1.06)),
         0: dict(key=.23, gamma=1.4, film=.8, flat=.55, punch=1.1, sat=1.22, sunmore=1.6, holeflat=.2, wb=(1.06, .96, 1.08)),
         1.3: dict(key=.25, gamma=1.4, film=.75, flat=.64, punch=1.1, sat=1.0, sunmore=1.4, holeflat=.4, wb=(1.05, .97, 1.10)),
         3.4: dict(key=.27, gamma=1.4, film=.7, flat=.72, punch=1.1, sat=.82, sunmore=1.3, holeflat=.55, wb=(1.05, .97, 1.10))}),
 # thin dark streaks: blue hour and night of a clear day
 'streaks': dict(deck=4.3, dome='K', light=dict(under=('K', -1, SIZE)), split=-99, haze=.06, under=1, veil=.55,
   heights=[-12, -8, -6.5, -5.5, -4.6, -3.8, -3],
   look={-8: dict(key=.055, gamma=1.25, film=.5, flat=.4, sat=1.0, fillin=1., wb=(1.26, .88, 1.10)),
         -4.6: dict(key=.13, gamma=1.35, film=.5, flat=.3, sat=1.12, fillin=1.1, sunmore=3., wb=(1.34, .84, 1.10)),
         -3: dict(key=.16, gamma=1.35, film=.6, flat=.35, sat=1.25, fillin=1.1, sunmore=2.3, wb=(1.26, .87, 1.08))}),
}
def look(field, el):
    keys = sorted(FIELDS[field]['look']); el = min(max(el, keys[0]), keys[-1]); b = next(i for i, k in enumerate(keys) if k >= el); a = max(0, b - 1)
    p, q = FIELDS[field]['look'][keys[a]], FIELDS[field]['look'][keys[b]]; t = 0 if a == b else (el - keys[a]) / (keys[b] - keys[a])
    base = dict(flat=.5, punch=1., hole=1., holeflat=0., grey=0., sat=1., wb=(1, 1, 1), sunmore=1., fillin=1., highmax=3., film=1., keep=.6)
    return {k: (np.array(p.get(k, base.get(k)), float) * (1 - t) + np.array(q.get(k, base.get(k)), float) * t) for k in set(base) | {'key', 'gamma'}}
