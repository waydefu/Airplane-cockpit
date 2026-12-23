# SPDX-License-Identifier: GPL-2.0-only
"""Flat maps of a cloud layer (periodic): t = signed water amount (0 = edge, 1 = thickest), b = waviness of the base.
python3 field.py NAME OUT   Own work: filtered noise folded by a made-up turbulent wind."""
import sys, json, numpy as np
from recipes import SKY
N = 2048
def spec(rng, L, lam, width=.5, stretch=1., ang=0., slope=None, lmin=0):
    """noise around wavelength lam (octaves width), or a power law below lam when slope is given"""
    k = np.fft.fftfreq(N, L / N); kx, ky = np.meshgrid(k, k); c, s = np.cos(ang), np.sin(ang)
    a, b = kx * c + ky * s, -kx * s + ky * c; q = np.hypot(a * stretch ** .5, b / stretch ** .5) + 1e-12      # long along ang
    if slope is None: f = np.exp(-.5 * (np.log2(q * lam) / width) ** 2) / q
    else: f = q ** (-(slope + 1) / 2) * (1 - np.exp(-(q * lam) ** 4)) * np.exp(-(q * max(lmin, 2.2 * L / N) * .5) ** 2)
    f[0, 0] = 0
    v = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * f).real; return (v / v.std()).astype(np.float32)
def grad(f, L):
    k = 2j * np.pi * np.fft.fftfreq(N, L / N); F = np.fft.fft2(f); return np.fft.ifft2(F * k[None, :]).real.astype(np.float32), np.fft.ifft2(F * k[:, None]).real.astype(np.float32)
def sample(f, x, y):
    x0, y0 = np.floor(x), np.floor(y); fx, fy = (x - x0).astype(np.float32), (y - y0).astype(np.float32); i, j = x0.astype(np.int32) % N, y0.astype(np.int32) % N; i1, j1 = (i + 1) % N, (j + 1) % N
    return (f[j, i] * (1 - fx) + f[j, i1] * fx) * (1 - fy) + (f[j1, i] * (1 - fx) + f[j1, i1] * fx) * fy
def flat(m):
    """even distribution 0..1, so that the cover can be chosen exactly"""
    h, e = np.histogram(m, 4096); c = np.cumsum(h) / m.size; return np.interp(m, e[1:], c).astype(np.float32)
def build(p):
    rng = np.random.default_rng(p["seed"]); L = p["L"]; m = np.zeros((N, N), np.float32); st = np.radians(p.get("ang", 0))
    for kind, amp, lam, stretch, *more in p["parts"]:
        if kind == "cells": g = spec(rng, L, lam, more[0] if more else .35, stretch, st); g = np.abs(g) ** .7; g = (g - g.mean()) / g.std()
        elif kind == "waves": g = spec(rng, L, lam, .22, stretch, st + (np.radians(more[0]) if more else 0))
        elif kind == "turb": g = spec(rng, L, lam, stretch=stretch, ang=st, slope=more[0] if more else 2.4)
        m += amp * g
    # fold it: carry every point backwards through a wind with eddies of all sizes
    gy, gx = np.mgrid[0:N, 0:N].astype(np.float32); x, y = gx.copy(), gy.copy()
    for amp, lam in p["fold"]:
        psi = spec(rng, L, lam, slope=4.6); u, v = grad(psi, L); s = np.hypot(u, v).std() + 1e-9; n = 8; h = amp / (L / N) / n / s
        for _ in range(n): a, b = sample(v, x, y), sample(-u, x, y); x += h * a; y += h * b
    m = sample(m, x, y); m = flat(m); cov = p["cover"]; t = (m - (1 - cov)) / cov
    fine = sample(spec(rng, L, p.get("fine_lam", 500), slope=2.4), x, y); t += p.get("fine", .06) * fine
    b = spec(rng, L, p.get("base_lam", 1500), .8, 1.5, st); b = sample(b, x, y) * .7 + .3 * fine
    return t.astype(np.float32), b.astype(np.float32)
if __name__ == "__main__":
    p = SKY[sys.argv[1]]; t, b = build(p); t.tofile(sys.argv[2] + ".t"); b.tofile(sys.argv[2] + ".b"); print("cover", (t > 0).mean())
