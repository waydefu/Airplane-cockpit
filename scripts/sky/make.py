# SPDX-License-Identifier: GPL-2.0-only
"""Slow drawings -> the files of the page. python3 make.py pictures|tables|all [FIELD...]   (see skies.py)
FIELD-t (what comes through), FIELD-light-REGIME (sunlight, evened out over the angle to the sun), FIELD-fill (skylight): round pictures
tables FIELD+EL: five colour tables 64 x 64, light of the scene and how the picture is developed"""
import sys, json, os, subprocess, gzip, math, numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
import maps
from maps import *
from skies import FIELDS, look, regime
O = '../out/'; OUT = O + 'web/'; N = 64; SUN_AT = {'cirrus': ('CD', 'CE')}
os.makedirs(OUT, exist_ok=True); _d = {}
def dome(name, w, h):
    if name not in _d: _d[name] = load(f'{O}{name}.f32', w, h)
    return _d[name]
def crisp(S, o, g, size):
    """more difference between neighbouring parts of a cloud, as a camera gives it; nothing changes over large distances"""
    im = lambda v: Image.fromarray(v.astype('f4')); h, w = S.shape; soft = lambda v: np.asarray(im(v).resize((w // size, h // size), Image.BOX).resize((w, h), Image.BICUBIC)); m = np.maximum(soft(S * o), 1e-4) / np.maximum(soft(o), 1e-3); return S * np.clip(S / np.maximum(m, 1e-3), .2, 4) ** g
def pictures(f):
    F = FIELDS[f]
    if 'dome' not in F: return
    w, h = next(q[2:] for q in F['light'].values() if q[0] == F['dome']); d = dome(F['dome'], w, h); e, a = dirs(h, w); o = 1 - np.clip(d[..., 0], 0, 1); T = (1 - o) * np.clip((np.degrees(e) - F['closed']) / 1.2, 0, 1).astype('f4'); s = {}
    W = np.cos(e) * np.gradient(e[:, 0])[:, None]; s['seen'] = np.float32(((T < .5) * W).sum() / W.sum() / w); print(f, 'share of the sky covered %.2f' % s['seen'])
    A = fill(d[..., 2] / np.maximum(o, .02), o); am = float(np.percentile(A[o > .02], 99.5)) * 1.05; A = np.clip(crisp(A / am, o + 1e-3, F['crisp'], 32), 0, 1); s['am'] = am; box = lambda v, n: np.asarray(Image.fromarray(v.astype('f4')).resize((n, n), Image.BOX))
    t = to_disc(T, 2048); np.save(O + f + '-t.npy', t.astype('f2')); enc8(t).save(O + f + '-t.png'); q = to_disc(A, 1024); enc8(box(q, 512)).save(O + f + '-fill.png'); s['t'] = box(t, 256); s['a'] = box(q, 256)
    for r, (n, sun, w, h) in F['light'].items():
        d = dome(n, w, h); o = 1 - d[..., 0]; e, a = dirs(h, w); x, m = lobe(d, sun); q = np.interp(angle(e, a, sun), x, m); S = np.minimum(fill(crisp(np.power(np.clip(d[..., 1] / np.maximum(o, .02) / q, 1e-4, 20), F['punch'][r]), o, F['crisp'], w // 128), o), 4)
        S = to_disc(S, 1536); enc8(np.sqrt(S / 4)).save(O + f'{f}-light-{r}.png'); s['s-' + r] = box(S, 256); s['x-' + r] = x; s['m-' + r] = m
    np.savez(O + f + '-small.npz', **s); _d.clear(); print(f, 'pictures', am, flush=True)
def light_at(el, deck, haze):
    """tables of lut.cpp for a sun and a layer: sky, air before the cloud, sunlight, skylight; the light on the ground"""
    n = O + 'lut/%+.1f_%.2f_%.2f.lut' % (max(el, -8), deck, haze)
    if not os.path.exists(n): os.makedirs(O + 'lut', exist_ok=True); subprocess.check_call(['../lut', str(max(el, -8)), '.005', str(deck), str(haze), '.8', n + '.part'], stdout=subprocess.DEVNULL); os.replace(n + '.part', n)
    return lut(n)
lum = lambda c: (c @ lumv)[..., None]
grade = lambda c, g: c * (1 - g) + g * lum(c)
VV = (np.arange(N) + .5) / N; LE = 90 * (.35 * VV + .65 * VV * VV) * R; LA = VV * VV * np.pi
def apart(el, w): return round(el + float(w), 1), round(max(el - float(w), min(el, -1.7)), 1) # below that the red is gone
def table(f, el, z=None, ex=None):
    F = FIELDS[f]; k = look(f, el); hz = F['haze']; t, xx = light_at(el, F['deck'], hz); th = angle(LE[:, None], LA[None], el); up = LE[:, None, None]; js = {}; ss = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - a) / (b - a), 0, 1))
    t0 = t[0] * k['hole'] * (1 + .45 * ss(60, 150, th)[..., None] * ss(10, 30, el)); t1 = grade(t[1], k['grey']); t2 = t[2]; t3 = grade(t[3], k['grey'])
    if k['narrow'] > 0: # the glow in the haze round a low sun: a small one, as in clean air
        g = (1 - k['narrow'] * ss(4, 13, th) * (1 - ss(32, 75, th)))[..., None]; t0 = t0 * g; t1 = t1 * g
    if k['glow'] > 0: # the strip of light over the place where the sun went down
        g = np.exp(-(np.degrees(up) / 5.5) ** 1.2) * np.exp(-(np.degrees(LA)[None, :, None] / 62) ** 2); t0 = t0 * (1 + k['glow'] * g * np.array([1.5, .72, .16])); t1 = t1 * (1 + .5 * k['glow'] * g * np.array([1.4, .7, .3]))
    if k['warm'] > 0: # below, towards the sun, it still stands higher over the clouds: gold; above pink
        lo, hi = [light_at(q, F['deck'], hz)[0][2] for q in apart(el, k['warm'])]; m = lum(t2); g = ss(3, 24, np.degrees(up)); mixed = (lo / np.maximum(lum(lo), 1e-7)) * (1 - g) + (hi / np.maximum(lum(hi), 1e-7)) * g; w = .8 * (lum(hi) > 1e-5); t2 = t2 * (1 - w) + m * mixed * w
    if 'light' in F:
        r = regime(f, el); am = float(z['am']); x, m = z['x-' + r], z['m-' + r]; mm = m[8:16].mean(); fl = mm * (np.interp(th, x, m) / mm) ** (1 - k['flat']); t2 = t2 * fl[..., None] * k['sunmore'] * (1 - k['fall'] * ss(20, 110, th))[..., None]; t3 = t3 * am * k['fillin']
        if F.get('front'):
            q = light_at(el, F['front'], hz)[0]; w = (LE[:, None] > .1) & (LE[:, None] < .7); js['front'] = [round(float(np.clip((lum(q[i])[..., 0] * w).sum() / max((lum(t[i])[..., 0] * w).sum(), 1e-9), 0, 1.2)), 3) for i in (2, 3)]
    else: q = light_at(el, 1.5, hz)[0]; t1, t2, t3 = grade(q[1], k['grey']), q[2] * k['sunmore'], grade(q[3], k['grey']) * .45 # for clouds that are seen from above
    t4 = t0
    if F['high'] == 'cirrus':
        q = light_at(el, 7.8, hz)[0]; n = SUN_AT['cirrus'][0 if el > 5 else 1]; cx, cm = lobe_thin(dome(n, 2048, 512), 38 if el > 5 else -1); fc = np.minimum(np.interp(th, cx, cm), 2.2); t4 = q[1] + (q[2] * fc[..., None] * 1.25 + q[3] * .55) * 1.1
    if f == 'grey': # under a closed sky: a sheet through which the sun is only a brighter place, and slabs before it that have their light from it
        dusk = float(np.clip((4 - el) / 6, 0, 1)); even = lambda c: np.median(c, 1, keepdims=True); base = even(t1) * .5 + even(t2) * .9 + even(t3) * 1.0; base = base * .35 + base[34:35] * .65; base = grade(base, .72)
        t0 = base * (1.18 + .75 * np.exp(-(th / 24) ** 2)[..., None] * (1 - dusk) + .5 * np.exp(-(th / 40) ** 2)[..., None]) * (1 + .15 * (1 - up / 1.57)); t0 = t0 * (.55 + .45 * ss(2, 32, np.degrees(up))); t4 = t0 * np.array([.88, .89, .91]) # a gap in the lower layer is a little lighter than the layer
        down = .62 + .38 * ss(2, 32, np.degrees(up)); t1 = (even(t1) * .55 + base * .10) * down; t1 = grade(t1, .4); t2 = base * .50 * down * (1 + .5 * np.exp(-(th / 45) ** 2)[..., None]); t3 = base * .55 * down * np.array([.96, 1., 1.05])
    if F.get('torn'): js['front'] = list(F['torn']) # torn pieces under a closed sky are darker than what is behind them
    high = float(np.clip((el - 5) / 20, 0, 1)); cool = 1 - high * np.array([.14, .015, 0.]); t0 = t0 * cool if f != 'grey' else t0
    t0, t1, t2, t3, t4 = [np.broadcast_to(q, (N, N, 3)) for q in (t0, t1, t2, t3, t4)]
    def blue(c): # opposite a low sun the air is grey-blue to violet, not green
        m = c.max(-1); w = ss(0, .25, (c[..., 2] - c[..., 0]) / np.maximum(m, 1e-9)) * float(np.clip((9 - el) / 6, 0, 1)); c = c.copy(); mid = c[..., 0] * .62 + c[..., 2] * .38; c[..., 1] -= .8 * w * np.maximum(c[..., 1] - mid, 0); return c
    t0, t1, t4 = [blue(q) for q in (t0, t1, t4)]
    tabs = np.stack([np.clip(np.maximum(lum(q) + (q - lum(q)) * k['sat'], 0) * k['wb'], 0, 60) for q in (t0, t1, t2, t3, t4)]); sun = xx[:3] * k['wb'] / np.pi
    T, S, A = (z['t'], np.minimum(z['s-' + r], 4), z['a']) if 'light' in F else (np.ones((256, 256), 'f4'),) * 3
    def seen(e, az):
        u = np.sqrt(np.abs((az + np.pi) % (2 * np.pi) - np.pi) / np.pi) * N; v = fv(np.degrees(e)) * N; q = [bil(tabs[i], u, v) for i in range(5)]; t_, s_, a_ = [at_disc(w, e, az)[..., None] for w in (T, S, A)]; return t_ * q[0] + (1 - t_) * (q[1] + q[2] * s_ + q[3] * a_)
    if ex is None: # brightness: the middle of the picture straight below the sun, or beside it by day
        az, e2 = rays(320, 144, 50, 15 if el > 5 else 0, 17); o = seen(np.maximum(e2, 0), az); ex = float(k['key'] / np.exp(np.log((o @ lumv)[e2 > .02] + 1e-9).mean()))
    if el <= -12: # night: air glow, the town from below, the moon from above; not a calculation but chosen
        low = np.exp(-up * 6.); town = np.array([.040, .034, .032]); ex = 1.; one = np.ones((N, N, 1)); air = np.array([.0050, .0075, .0145]); shut = f == 'grey'
        t0 = one * (air * (1 + .5 * low) + town * low * .55); t1 = one * town * low * .42; t2 = one * np.array([.0236, .0187, .0152]) * (.25 + .75 * np.exp(-up * 1.6)) * (1.1 if shut else 1.6); t3 = one * np.array([.0085, .0104, .0152]) * 2.1; t4 = one * (air * 2.1 + town * low * .6)
        far = 1 - np.exp(-up * 9.); t1 = t1 + one * town * .30 * (1 - far); t2 = t2 * far; t3 = t3 * (.3 + .7 * far)
        if shut: town = np.array([.0365, .0345, .0350]); t0 = one * town * (.30 + .30 * low); t4 = t0 * .82; t1 = (t1 + one * town * .16) * 1.25; t2 = t2 * .85; t3 = t3 * .8
        tabs = np.stack([t0, t1, t2, t3, t4]); sun = np.zeros(3)
    else:
        tabs = tabs * ex; y = np.maximum(lum(tabs), 1e-9); a, p = k['knee']; g = np.where(y > a, a * (y / a) ** p / y, 1.); tabs = tabs * g # the glow is held back
    sun = sun * ex; e2, a2 = [q for q in disc(128)]; v = 1 - fv(np.degrees(e2)); inside = np.hypot(*np.meshgrid(*[((np.arange(128) + .5) / 64 - 1) / EDGE] * 2)) <= 1; sky = seen(e2, a2); de = (90 * (.35 + 1.3 * (1 - v)) * R) / np.maximum(v, 1e-3); w = np.where(inside, np.cos(e2) * np.sin(e2) * de, 0)[..., None] * (2 / 128 / EDGE) ** 2; amb = (sky * w).sum((0, 1)) / np.pi
    passes = {'clear': 1., 'few': .9, 'scattered': .75, 'broken': .45, 'grey': .02}[f]
    maps.GAMMA = float(k['gamma']); maps.KEEP = float(k['keep']); maps.FILM = float(k['film']); dvp = lambda c: curve(np.asarray(c, 'f4').reshape(-1, 3)).reshape(np.shape(c))
    y32 = (np.arange(32) / 31.) ** 2 * 90 * R; ring = np.linspace(-np.pi, np.pi, 64, endpoint=False); Tz, Sz, Az = [at_disc(c, y32[:, None], ring[None]).mean(1)[:, None, None] for c in (T, S, A)]; uu2 = np.broadcast_to((np.arange(32) / 31.) * N, (32, 32)); vv2 = np.broadcast_to(fv(np.degrees(y32))[:, None] * N, (32, 32)); q = [bil(tabs[i], uu2, vv2) for i in range(5)]
    air = for_aces(dvp(Tz * q[0] + (1 - Tz) * (q[1] + q[2] * Sz + q[3] * Az))); am2 = for_aces(dvp(amb * .3)) / .3; both = for_aces(dvp((amb + np.maximum(sun, 0) * passes) * .3)) / .3
    js.update(gamma=round(float(k['gamma']), 4), keep=float(k['keep']), film=round(float(k['film']), 4), disc=[round(float(c), 3) for c in np.minimum(xx[:3] * ex * 40, 60)] if el > -1 and f != 'grey' else [0, 0, 0], ambient=[round(float(c), 5) for c in am2], sun=[round(float(c), 5) for c in np.maximum(both - am2, 0)], ex=round(ex, 3))
    return tabs, air, js
def packed(tabs, air): # half floats, rounded to 1/256 of their value, as steps from neighbour to neighbour, high and low bytes apart
    out = []
    for a in (tabs, air[None]): a = (a.astype('f2').view('u2').transpose(0, 3, 1, 2).astype('i4') + 4) & ~7; a[..., 1:] -= a[..., :-1].copy(); a[..., 1:, 0] -= a[..., :-1, 0].copy(); u = (a & 65535).astype('u2').ravel(); out += [(u >> 8).astype('u1'), (u & 255).astype('u1')]
    return np.concatenate(out).tobytes()
def small(f): return dict(np.load(f'{O}{f}-small.npz')) if 'light' in FIELDS[f] else None
def ready(fields):
    """all the light first, several at a time"""
    jobs = set()
    for f in fields:
        F = FIELDS[f]
        for el in F['nodes']:
            d = [F['deck']] + ([F['front']] if F.get('front') else []) + ([7.8] if F['high'] == 'cirrus' else []); jobs |= {(el, q, F['haze']) for q in d + ([1.5] if 'light' not in F else [])}; w = float(look(f, el)['warm']); jobs |= {(q, F['deck'], F['haze']) for q in apart(el, w) if w > 0}
    with ThreadPoolExecutor(3) as p: list(p.map(lambda j: light_at(*j), sorted(jobs)))
def tables(f):
    z = small(f); info = []
    for el in FIELDS[f]['nodes']:
        tabs, air, js = table(f, el, z); b = gzip.compress(packed(tabs, air), 9, mtime=0); n = '%s%s.sky' % (f, ('%+.1f' % el).replace('+', 'p').replace('-', 'm').replace('.', '')); open(OUT + n, 'wb').write(b); info.append(dict(el=el, file=n, **js))
    json.dump(info, open(f'{O}{f}-info.json', 'w')); print(f, 'tables', len(info), flush=True)
if __name__ == '__main__':
    what = sys.argv[1]; fields = sys.argv[2:] or list(FIELDS); coloured = [f for f in fields if 'only' not in FIELDS[f]]
    if what in ('pictures', 'all'): [pictures(f) for f in fields]
    if what in ('tables', 'all'): ready(coloured); [tables(f) for f in coloured]
