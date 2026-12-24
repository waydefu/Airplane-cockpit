# SPDX-License-Identifier: GPL-2.0-only
"""The two layers without forms of their own, each one round picture: thin.py -> ../out/cirrus.npy (how much it covers: white threads and
veils) and ../out/sheet.npy (0 light .. 1 dark: the underside of a high closed layer). Own work: noise folded by a made-up wind."""
import numpy as np, field
from field import spec, grad, sample, flat
from maps import *
N = field.N; CIRRUS = 14 # another number gives another sky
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
def streaks(L, seeds, ang, bend, length, width):
    """what falls out of every seed and is drawn out by the wind: a thread that bends, widens and fades. metres; bend in radians over its length"""
    m = 60; s = (np.arange(m) + .5) / m; dx = length / m; a = ang + bend * s ** .8; x, y = np.cumsum(np.cos(a)) * dx, np.cumsum(np.sin(a)) * dx; px = L / N; fx, fy = np.fft.rfftfreq(N, px), np.fft.fftfreq(N, px)
    # the sum of soft dots along the thread, written down where to spread the seeds is a product
    w = width * (.35 + 1.9 * s ** 1.3); one = lambda f, at: np.exp(-2 * (np.pi * w[:, None] * f[None]) ** 2 - 2j * np.pi * f[None] * at[:, None]); K = (one(fy, y) * (s ** .25 * np.exp(-1.7 * s) / m)[:, None]).T @ one(fx, x)
    return np.fft.irfft2(np.fft.rfft2(seeds) * K, (N, N)).astype(np.float32)
def cirrus(n=1536):
    """bands with one spine each: from it the threads leave to one side; soft veil between, much of the sky open"""
    L = 72000; rng = np.random.default_rng(CIRRUS); st = np.radians(28); px = L / N; o = np.zeros((N, N), np.float32); tufts = flat(spec(rng, L, 2200, 1.1))
    for kind in range(5):
        seeds = np.zeros((N, N), np.float32); side = 1 if kind % 2 else -1; leave = st + np.radians(rng.uniform(16, 34)) * side
        for _ in range(4):
            c = rng.uniform(0, L, 2); q = np.linspace(-.5, .5, int(rng.uniform(9000, 26000) / 14)); a = st + rng.uniform(-.5, .5) * q; off = lambda: rng.normal(0, 130, q.size) * rng.choice([.2, 1, 3], q.size)
            i, j = (((c[k] + np.cumsum(f(a)) * 14 + off()) / px).astype(int) % N for k, f in enumerate((np.cos, np.sin)))
            np.add.at(seeds, (j, i), (rng.random(q.size) ** 12 * np.clip(1.15 - (2 * q) ** 2, 0, 1) * np.clip(tufts[j, i] * 2.2 - .7, 0, 1) ** 1.5).astype(np.float32))
        bend, long, wide = rng.uniform(.5, 1.) * side, rng.uniform(5000, 13000), rng.uniform(45, 90)
        for part, w in ((.30, 1), (.30, 2.6), (.65, 9)): o += part * streaks(L, seeds, leave, bend, long, wide * w) # hair, strands and the haze that holds them together
    fuzz = spec(rng, L, 2600, stretch=3, ang=st, slope=2.6); veil = np.clip((flat(spec(rng, L, 14000, stretch=3, ang=st, slope=3.2)) - .62) / .38, 0, 1); o = o / np.percentile(o, 99.3)
    o, fuzz, veil = folded(rng, L, (o, fuzz, veil), [(1500, 34000), (70, 9000), (16, 1600)]); f = np.fft.fftfreq(N, px); soft = np.fft.ifft2(np.fft.fft2(o) * np.exp(-2 * (np.pi * 900) ** 2 * (f[None] ** 2 + f[:, None] ** 2))).real
    d = 1.25 * np.clip(o * (1 + .30 * fuzz), 0, None) ** .85 + .38 * np.clip(soft, 0, None) + .13 * veil * (1 + .3 * fuzz); return seen((1 - np.exp(-np.clip(d - .015, 0, None))).astype(np.float32), L, 7.8, n)
def sheet(n=1024):
    L = 60000; rng = np.random.default_rng(19); st = np.radians(24)
    big = spec(rng, L, 11000, stretch=1.7, ang=st, slope=2.7); rolls = spec(rng, L, 2600, .4, 3.5, st + .1); small = spec(rng, L, 1500, stretch=1.4, ang=st, slope=2.2)
    big, rolls, small = folded(rng, L, (big, rolls, small), [(700, 16000), (120, 5000), (30, 1500)]); return seen(np.clip(.5 + .19 * big + .14 * rolls + .03 * small, 0, 1).astype(np.float32), L, 3.0, n)
if __name__ == '__main__':
    c = cirrus(); s = sheet(); np.save('../out/cirrus.npy', c.astype('f2')); np.save('../out/sheet.npy', s.astype('f2')); e, a = disc(c.shape[0]); print('cirrus: share over .5 %.2f, over .15 %.2f' % ((c > .5).mean(), (c > .15).mean()))
