# SPDX-License-Identifier: GPL-2.0-only
"""Slow drawings -> the files of the page. python3 make.py pictures|tables|all|high [FIELD...]   (see skies.py)
FIELD-t (what comes through), FIELD-light-REGIME (sunlight, evened out over the angle to the sun), FIELD-fill (skylight), high (thin high cloud)
tables FIELD+EL: five colour tables 64 x 64, light of the scene and how the picture is developed"""
import sys, json, os, subprocess, zlib, gzip, math, numpy as np
from PIL import Image
import maps
from maps import *
from skies import FIELDS, look
OUT = '../out/web/'; N = 64
os.makedirs(OUT, exist_ok=True)
_d = {}
def dome(name, size):
    if name not in _d: _d[name] = load(f'../out/{name}.f32', *size)
    return _d[name]
def through(f):
    F = FIELDS[f]; d = dome(F['dome'], (4096, 1024)); T = np.clip(d[..., 0], 0, 1); e, a = dirs(1024, 4096)
    return T * np.clip((np.degrees(e) - F['closed']) / 1.2, 0, 1).astype('f4') if F.get('closed') else T
def sunlit(f, regime, punch=1.2):
    n, sun, (w, h) = FIELDS[f]['light'][regime]; d = dome(n, (w, h)); o = 1 - d[..., 0]; e, a = dirs(h, w); x, m = lobe(d, sun); q = np.interp(angle(e, a, sun), x, m)
    S = np.power(np.clip(d[..., 1] / np.maximum(o, .02) / q, 1e-4, 20), punch); return fill(np.minimum(S, 4), o), x, m
def filled(f):
    d = dome(FIELDS[f]['dome'], (4096, 1024)); o = 1 - d[..., 0]; A = fill(d[..., 2] / np.maximum(o, .02), o); am = float(np.percentile(A[o > .02], 99.5)) * 1.05; return A / am, am
PUNCH = dict(fair=dict(side=1.3, high=1.5), broken=dict(side=1.55, high=1.95), closed=dict(high=1.4), burning=dict(under=1.2), layers=dict(under=1.), streaks=dict(under=1.))
def pictures(f):
    F = FIELDS[f]; T = through(f); A, am = filled(f); np.save(f'../out/{f}-t.npy', T.astype('f2')); enc8(T).save(f'../out/{f}-t.png'); box = lambda v, s: np.asarray(Image.fromarray(v.astype('f4')).resize(s, Image.BOX))
    enc8(box(A, (1024, 256))).save(f'../out/{f}-fill.png'); s = dict(t=box(T, (256, 128)), a=box(A, (256, 128)), am=am)
    for r in F['light']:
        S, x, m = sunlit(f, r, PUNCH[f][r]); enc8(np.sqrt(S / 4)).resize((3072, 768), Image.LANCZOS).save(f'../out/{f}-light-{r}.png'); s['s-' + r] = box(S, (256, 128)); s['x-' + r] = x; s['m-' + r] = m
    # the clouds right around the sun decide how much sunlight comes down
    np.savez(f'../out/{f}-small.npz', **s); print(f, 'pictures', am)
def table(f, el, z, ex=None, quiet=False):
    F = FIELDS[f]; k = look(f, el); r = [q for q in F['light']][-1 if el >= F['split'] else 0]; am = float(z['am']); x, m = z['x-' + r], z['m-' + r]; mm = m[8:16].mean(); L = '../out/lut-%s%+.1f' % (f, el)
    for deck, name in ((F['deck'], L), (7.8, L + 'h')):
        if not os.path.exists(name + '.lut'): subprocess.check_call(['../lut', str(max(el, -8)), '.005', str(deck), str(F['haze']), str(F['under'] if name == L else 1), name + '.lut'], stdout=subprocess.DEVNULL)
    t, xx = lut(L + '.lut'); th2, _ = lut(L + 'h.lut'); vv = (np.arange(N) + .5) / N; le = 90 * (.35 * vv + .65 * vv * vv) * R; uu = (np.arange(N) + .5) / N; la = uu * uu * np.pi; th = angle(le[:, None], la[None], el)
    fl = np.interp(th, x, m) / mm; fl = mm * fl ** (1 - k['flat']); g = k['grey']; des = lambda c, g: c * (1 - g) + g * (c @ lumv)[..., None]; t0 = t[0] * k['hole']
    if k['holeflat']:
        y = t0 @ lumv; m0 = np.median(t0[:, 26:], 1, keepdims=True); y0 = m0 @ lumv; g0 = np.maximum(y / y0, 1); t0 = m0 * (np.minimum(y / y0, 1) * g0 ** (1 - k['holeflat']))[..., None]
    t1 = des(t[1], g); t2 = t[2] * fl[..., None] * k['sunmore']; t3 = des(t[3], g) * am * k['fillin']
    high = np.clip((el - 5) / 20, 0, 1); t0 = t0 * (1 - high * np.array([.14, .015, 0.])); t1 = t1 * (1 - high * np.array([.05, 0, .02])); t3 = t3 * (1 - high * np.array([.05, 0, .02])) # by day the sky is a little less violet than the calculation has it
    if F['veil']:
        c = dome('CD' if el > 5 else 'CE', (2048, 512)); cx, cm = lobe_thin(c, 38 if el > 5 else -1); fc = np.minimum(np.interp(th, cx, cm), k['highmax']); t4 = th2[1] + th2[2] * fc[..., None] + th2[3] * .5
    else: t4 = t0
    if f == 'closed': # nothing under a closed layer sees the sun: much light is lost on the way and the rest has no direction
        dusk = np.clip((4 - el) / 6, 0, 1); t2 = des(t2, .5); t0 = des(t0, .3 + .4 * dusk) * (1 - .55 * dusk); t1 = t1 * .35 + np.median(t1, 1, keepdims=True) * .75; t1 = des(t1, .35); t3 = des(t3, .3)
    tabs = [np.clip(np.maximum((y := (q @ lumv)[..., None]) + (q - y) * k['sat'], 0) * k['wb'], 0, 60) for q in (t0, t1, t2, t3, t4)]; tabs = np.stack(tabs)
    dvp = lambda c: curve(np.asarray(c, 'f4').reshape(-1, 3)).reshape(np.shape(c)); maps.GAMMA = float(k['gamma']); maps.KEEP = float(k['keep']); maps.FILM = float(k['film']); sun = xx[:3] * k['wb'] / np.pi
    T, S, A = z['t'], np.minimum(z['s-' + r], 4), z['a']
    if ex is None: # brightness: the middle of the picture straight below the sun, or beside it by day
        small = [q[..., None] for q in (T, S, A)]; az, e2 = rays(320, 144, 50, 15 if el > 5 else 0, 17); u = np.sqrt(np.abs((az + np.pi) % (2 * np.pi) - np.pi) / np.pi) * N; v = fv(np.degrees(np.maximum(e2, 0))) * N; q = [bil(tabs[i], u, v) for i in range(4)]
        Tq, Sq, Aq = [bil(w, (az / 2 / np.pi + .5) * 256, fv(np.degrees(np.maximum(e2, 0))) * 128, True) for w in small]; o = Tq * q[0] + (1 - Tq) * (q[1] + q[2] * Sq + q[3] * Aq); ex = float(k['key'] / np.exp(np.log((o @ lumv)[e2 > .02] + 1e-9).mean()))
    if el <= -12: # night: air glow, the town from below, the moon from above; not a calculation but chosen
        e = le[:, None, None]; low = np.exp(-e * 6.); town = np.array([.040, .034, .032]); ex = 1.; one = np.ones((N, N, 1)); air = np.array([.0050, .0075, .0145])
        t0 = one * (air * (1 + .5 * low) + town * low * .55); t1 = one * town * low * .42; t2 = one * np.array([.030, .0235, .0175]) * (.35 + .65 * np.exp(-e * 1.6)) * (1.6 if f != 'closed' else 1.1); t3 = one * np.array([.0085, .0100, .0145]) * 1.3; t4 = one * (air * 2.1 + town * low * .6)
        far = 1 - np.exp(-e * 9.); t1 = t1 + one * town * .30 * (1 - far); t2 = t2 * far; t3 = t3 * (.3 + .7 * far)
        if f == 'closed': t0 = t0 * .6 + one * town * .20; t1 = (t1 + one * town * .16) * 1.25; t2 = t2 * .85; t3 = t3 * .8
        tabs = np.stack([t0, t1, t2, t3, t4]); sun = np.zeros(3)
    else: tabs = tabs * ex
    sun = sun * ex; e2, a2 = dirs(128, 256); E = np.broadcast_to(e2, (128, 256)); Z = np.broadcast_to(a2, (128, 256)); u = np.sqrt(np.abs(Z) / np.pi) * N; v = fv(np.degrees(E)) * N; q = [bil(tabs[i], u, v) for i in range(5)]
    sky = T[..., None] * q[0] + (1 - T[..., None]) * (q[1] + q[2] * S[..., None] + q[3] * A[..., None]); w = (90 * (.35 + 1.3 * (np.arange(128) + .5) / 128) / 128 * R)[:, None] * (2 * np.pi / 256) * np.cos(E) * np.sin(E); amb = (sky * w[..., None]).sum((0, 1)) / np.pi
    passes = {'fair': .92, 'broken': .45, 'closed': .04, 'burning': .5, 'layers': .6, 'streaks': .8}[f]
    y32 = (np.arange(32) / 31.) ** 2 * 90 * R; zr = np.clip((fv(np.degrees(y32)) * 128).astype(int), 0, 127); Tz, Sz, Az = [c.mean(1)[zr][:, None, None] for c in (T, S, A)]; uu2 = np.broadcast_to((np.arange(32) / 31.) * N, (32, 32)); vv2 = np.broadcast_to(fv(np.degrees(y32))[:, None] * N, (32, 32)); q = [bil(tabs[i], uu2, vv2) for i in range(5)]
    air = for_aces(dvp(Tz * q[0] + (1 - Tz) * (q[1] + q[2] * Sz + q[3] * Az))); am2 = for_aces(dvp(amb * .3)) / .3; both = for_aces(dvp((amb + np.maximum(sun, 0) * passes) * .3)) / .3
    js = dict(gamma=round(float(k['gamma']), 4), keep=float(k['keep']), film=round(float(k['film']), 4), disc=[round(float(c), 3) for c in np.minimum(xx[:3] * ex * 40, 60)] if el > -1 else [0, 0, 0], ambient=[round(float(c), 5) for c in am2], sun=[round(float(c), 5) for c in np.maximum(both - am2, 0)], ex=round(ex, 3))
    return tabs, air, js
def packed(tabs, air): # half floats, rounded to 1/256 of their value, as steps from neighbour to neighbour, high and low bytes apart
    out = []
    for a in (tabs, air[None]): a = (a.astype('f2').view('u2').transpose(0, 3, 1, 2).astype('i4') + 4) & ~7; a[..., 1:] -= a[..., :-1].copy(); a[..., 1:, 0] -= a[..., :-1, 0].copy(); u = (a & 65535).astype('u2').ravel(); out += [(u >> 8).astype('u1'), (u & 255).astype('u1')]
    return np.concatenate(out).tobytes()
def tables(f):
    z = np.load(f'../out/{f}-small.npz'); info = []; tot = 0
    for el in FIELDS[f]['heights']:
        tabs, air, js = table(f, el, z); np.save('../out/tab-%s%+.1f.npy' % (f, el), tabs.astype('f2')); b = gzip.compress(packed(tabs, air), 9, mtime=0); n = '%s%s.sky' % (f, ('%+.1f' % el).replace('+', 'p').replace('-', 'm').replace('.', '')); open(OUT + n, 'wb').write(b); info.append(dict(el=el, file=n, **js)); tot += len(b)
        print(f, el, js['ex'], len(b), js['ambient'], js['sun'], flush=True)
    json.dump(info, open(f'../out/{f}-info.json', 'w'))
if __name__ == '__main__':
    what = sys.argv[1]
    if what in ('high', 'all'): enc8(np.sqrt(np.clip(1 - dome('CD', (2048, 512))[..., 0], 0, 1))).save('../out/high.png')
    for f in sys.argv[2:] or ([] if what == 'high' else FIELDS):
        if what in ('pictures', 'all'): pictures(f)
        if what in ('tables', 'all'): tables(f)
