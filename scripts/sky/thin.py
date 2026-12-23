# SPDX-License-Identifier: GPL-2.0-only
"""The two layers without forms of their own, each one round picture: thin.py -> ../out/cirrus.npy (how much it covers: white threads and
veils) and ../out/sheet.npy (0 light .. 1 dark: the underside of a high closed layer). Own work: noise folded by a made-up wind."""
import numpy as np, field
from field import spec, grad, sample, flat
from maps import *
N = field.N
def folded(rng, L, m, folds, steps=10):
    gy, gx = np.mgrid[0:N, 0:N].astype(np.float32); x, y = gx.copy(), gy.copy()
    for amp, lam in folds:
        u, v = grad(spec(rng, L, lam, .4), L); s = np.hypot(u, v).std() + 1e-9; h = amp / (L / N) / steps / s
        for _ in range(steps): a, b = sample(v, x, y), sample(-u, x, y); x += h * a; y += h * b
    return [sample(q, x, y) for q in m]
def seen(m, L, deck, n):
    """a flat map (periodic, L metres) at `deck` km, seen from the ground, four looks for every pixel"""
    out = 0
    for i, j in ((-.25, -.25), (.25, -.25), (-.25, .25), (.25, .25)):
        q = ((np.arange(n) + .5) / n * 2 - 1) / EDGE; x, y = np.meshgrid(q + i * 2 / n, q + j * 2 / n); v = np.clip(1 - np.hypot(x, y), 0, 1); e = 90 * (.35 * v + .65 * v * v) * R; a = np.arctan2(y, x)
        low = np.clip((np.degrees(e) - 1.2) / 5, 0, 1)
        d = way(np.sin(np.maximum(e, .002)), deck) * np.cos(e) * 1000 / (L / N); out = out + (sample(m, (d * np.cos(a)).astype(np.float64), (d * np.sin(a)).astype(np.float64)) * low + m.mean() * (1 - low)) / 4
    return out
def cirrus(n=1536):
    L = 72000; rng = np.random.default_rng(8); st = np.radians(28); w = np.radians(9)
    threads = spec(rng, L, 1700, stretch=26, ang=st, slope=2.1); fine = spec(rng, L, 600, stretch=20, ang=st + w, slope=2.0); hooks = spec(rng, L, 5200, .7, 4, st); puffs = spec(rng, L, 1500, stretch=2, ang=st, slope=1.9); area = spec(rng, L, 26000, stretch=2.2, ang=st, slope=3.4); veil = spec(rng, L, 12000, stretch=4, ang=st, slope=3)
    threads, fine, hooks, area, veil, puffs = folded(rng, L, (threads, fine, hooks, area, veil, puffs), [(420, 26000), (60, 8000)])
    where = np.clip((flat(area + .5 * hooks + .30 * threads) - .60) / .40, 0, 1); hair = np.clip(.62 + .22 * threads + .15 * fine + .10 * puffs, 0, 1.4)
    o = where * (.08 + .92 * hair ** 1.8) + .12 * np.clip((flat(veil) - .55) / .45, 0, 1) * (.6 + .4 * hair); o = 1 - np.exp(-1.05 * o); return seen(o.astype(np.float32), L, 7.8, n)
def sheet(n=1024):
    L = 60000; rng = np.random.default_rng(19); st = np.radians(24)
    big = spec(rng, L, 11000, stretch=1.7, ang=st, slope=2.7); rolls = spec(rng, L, 2600, .4, 3.5, st + .1); small = spec(rng, L, 1500, stretch=1.4, ang=st, slope=2.2)
    big, rolls, small = folded(rng, L, (big, rolls, small), [(700, 14000), (230, 3600), (80, 1200)]); return seen(np.clip(.5 + .19 * big + .09 * rolls + .10 * small, 0, 1).astype(np.float32), L, 3.0, n)
if __name__ == '__main__':
    c = cirrus(); s = sheet(); np.save('../out/cirrus.npy', c.astype('f2')); np.save('../out/sheet.npy', s.astype('f2')); e, a = disc(c.shape[0]); print('cirrus: share over .5 %.2f, over .15 %.2f' % ((c > .5).mean(), (c > .15).mean()))
