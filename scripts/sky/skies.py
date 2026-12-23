# SPDX-License-Identifier: GPL-2.0-only
"""Every cloud field of the page: which slow drawings it is made from and how it is developed, by the height of the sun.
A field stays the same at every hour; the hour only changes light and colours. Numbers between two heights are blended.
key: brightness. gamma: contrast. flat: how much of the glow towards the sun a camera takes away. punch: contrast of the sunlight.
hole: the open sky darker. grey: less blue in shaded clouds. sat: colour. wb: white balance. sunmore, fillin: sunlight, skylight in the
cloud. fall: how much less the side away from a low sun burns. warm: how far gold below and pink above lie apart (degrees of sun).
narrow: a smaller glow in the haze round the sun.
glow: more light in the strip where the sun went down. knee: above this brightness the glow is held back, so that clouds keep their shape round the sun."""
import numpy as np
DAY = [5.5, 8.5, 13, 20, 30, 45, 62, 85]
LOW = [-12, -8, -6, -4.6, -3.4, -2.4, -1.7, -1, -.3, .5, 1.4, 2.4, 3.6]
# base: underside in the drawing; at: underside in the scene (km); limit, wide: bytes and points of its largest picture; deck: height at which its light is calculated (km)
FIELDS = {
 'clear': dict(deck=7.8, high='cirrus', veil=.7, haze=.12, nodes=LOW + DAY),
 'few': dict(crisp=0.35, deck=.95, base=.76, at=.76, dome='W38', closed=.6, high='cirrus', veil=.5, haze=.15, nodes=LOW + DAY,
   light=dict(under=('WU', -3.5, 4096, 1024), side=('W8', 8, 3072, 768), high=('W38', 38, 4096, 1024)), punch=dict(under=1.1, side=1.4, high=1.7)),
 'scattered': dict(crisp=0.45, deck=1.25, base=1.5, at=1.07, dome='F38', closed=.8, high='cirrus', veil=.45, haze=.17, nodes=LOW + DAY, front=.72,
   light=dict(under=('FU', -3.5, 4096, 1024), side=('F8', 8, 3072, 768), high=('F38', 38, 4096, 1024)), punch=dict(under=1.1, side=1.4, high=1.6)),
 'broken': dict(crisp=0.3, limit=280000, deck=3.2, base=2.7, at=3.05, dome='B2', closed=.5, high='cirrus', veil=.45, haze=.17, nodes=LOW + DAY, front=.72,
   light=dict(under=('BU', -3.5, 4096, 1024), side=('B8', 8, 3072, 768), high=('B2', 38, 4096, 1024)), punch=dict(under=1.2, side=.98, high=2.0)),
 # single low clouds before the layer of another field
 'scud': dict(crisp=.5, deck=.72, base=.61, at=.61, dome='S38', closed=4., only='front', light=dict(under=('SU', -3.5, 2560, 640), side=('S8', 8, 2560, 640), high=('S38', 38, 2560, 640)), punch=dict(under=1.1, side=1.3, high=1.6)),
 'grey': dict(crisp=0.5, wide=1536, deck=.95, base=1.5, at=.76, dome='G38', closed=.9, high='sheet', veil=1., haze=.28, front=.45, torn=(.62, .72), nodes=[-12, -8, -5, -3, -1.2, 0, 1.3, 3] + DAY,
   light=dict(high=('G38', 38, 4096, 1024)), punch=dict(high=.8)),
}
SPLIT = [2.6, 14] # below: lit from under; above: lit from high; between: from the side
OPEN = {-12: dict(key=.05, gamma=1.3, film=.5),
 -8: dict(glow=1.6, key=.055, gamma=1.28, film=.5, flat=.35, sat=1.0, fillin=1.0, wb=(1.24, .89, 1.08)),
 -4.6: dict(glow=2.4, key=.12, gamma=1.36, film=.55, flat=.3, sat=1.1, fillin=1.05, sunmore=2.4, fall=.3, wb=(1.30, .87, 1.08)),
 -2.4: dict(glow=.8, key=.16, gamma=1.50, film=.8, flat=.3, sat=1.16, sunmore=2.8, fall=.45, warm=2., hole=.80, wb=(1.18, .91, 1.05), knee=(.6, .5)),
 -1: dict(key=.20, gamma=1.56, film=.85, flat=.35, sat=1.3, sunmore=4.6, fall=.45, warm=2.6, hole=.62, wb=(1.08, .95, 1.03), knee=(.55, .5)),
 .5: dict(key=.20, gamma=1.55, film=.85, flat=.35, sat=1.14, sunmore=1.75, fall=.45, warm=2.6, hole=.74, wb=(1.05, .95, 1.09), knee=(.5, .45)),
 2.4: dict(key=.22, gamma=1.5, film=.8, flat=.4, narrow=.4, sat=1.05, sunmore=1.35, fall=.35, warm=3.6, hole=.8, wb=(1.05, .955, 1.12), knee=(.45, .4)),
 5.5: dict(key=0.24, gamma=1.40, film=.65, flat=0.9, sat=1.35, sunmore=1.05, fillin=2.4, warm=1.6, narrow=0.72, hole=1.0, grey=.2, wb=(1.05, .96, 1.10), knee=(.34, .30)),
 13: dict(key=.29, gamma=1.42, film=.55, fillin=2.1, flat=.88, narrow=.78, hole=.88, grey=.32, sat=1.25, wb=(1.03, .975, 1.04), knee=(.38, .32)),
 38: dict(key=.35, gamma=1.46, film=.5, flat=.76, hole=.62, grey=.4, sat=1.1, sunmore=1.25, wb=(1.03, 1, .95), knee=(1., .6)),
 85: dict(key=.385, gamma=1.46, film=.5, flat=.76, hole=.62, grey=.4, sat=1.1, sunmore=1.25, wb=(1.03, 1, .95), knee=(1., .6))}
SHUT = {-8: dict(key=.045, gamma=1.25, film=.5, flat=.95, grey=.72, wb=(1.02, .98, 1.03)),
 -1.2: dict(key=.13, gamma=1.30, film=.5, flat=.93, grey=.68, sat=1.1, wb=(1.03, .985, 1.02)),
 3: dict(key=.30, gamma=1.35, film=.5, flat=.95, grey=.72, sat=.9, wb=(1.02, 1, .98)),
 38: dict(key=.42, gamma=1.18, film=.5, flat=.96, grey=.6, wb=(1.01, 1, .98)),
 85: dict(key=.42, gamma=1.18, film=.5, flat=.96, grey=.6, wb=(1.01, 1, .98))}
SMALL_GLOW = {5.5: dict(key=.23, narrow=.65, knee=(.36, .28), sat=1.18, wb=(1.07, .93, 1.10)), 13: dict(key=.29, narrow=.6, knee=(.5, .4), sat=1.12), 2.4: dict(narrow=.55)}
CHANGES = {'clear': SMALL_GLOW, 'few': SMALL_GLOW, 'scattered': SMALL_GLOW} # field -> {height of the sun: numbers that differ from the table above}
def look(field, el):
    base = dict(flat=.5, hole=1., grey=0., sat=1., wb=(1, 1, 1), sunmore=1., fillin=1., film=1., keep=.6, fall=0., warm=0., narrow=0., glow=0., knee=(.6, .5)); L = SHUT if field == 'grey' else OPEN
    keys = sorted(L); e = min(max(el, keys[0]), keys[-1]); b = next(i for i, k in enumerate(keys) if k >= e); a = max(0, b - 1); t = 0 if a == b or keys[b] == e and b == 0 else (e - keys[a]) / (keys[b] - keys[a]); C = CHANGES.get(field, {})
    p, q = [{**base, **L[keys[i]], **C.get(keys[i], {})} for i in (a, b)]; return {k: np.array(p[k], float) * (1 - t) + np.array(q[k], float) * t for k in p}
def regime(field, el):
    l = FIELDS[field].get('light'); return None if not l else 'high' if len(l) == 1 or el >= SPLIT[1] else 'side' if el >= SPLIT[0] else 'under'
