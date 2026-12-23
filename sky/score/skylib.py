# SPDX-License-Identifier: GPL-2.0-only
"""Shared pieces: colour, masked blur, camera, regions. numpy and Pillow only."""
import json, math, os
import numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__))
R = math.pi / 180

def linear(s):
    s = np.asarray(s, np.float32)
    return np.where(s <= .04045, s / 12.92, ((s + .055) / 1.055) ** 2.4)
def encode(l):
    l = np.clip(l, 0, None)
    return np.where(l <= .0031308, l * 12.92, 1.055 * np.power(l, 1 / 2.4) - .055)
_A = np.array([[.4122214708, .5363325363, .0514459929], [.2119034982, .6806995451, .1073969566], [.0883024619, .2817188376, .6299787005]])
_B = np.array([[.2104542553, .7936177850, -.0040720468], [1.9779984951, -2.4285922050, .4505937099], [.0259040371, .7827717662, -.8086757660]])
def oklab(lin):
    """OKLab (Ottosson, public domain): L 0..1, a, b."""
    return np.cbrt(lin @ _A.T) @ _B.T
def luminance(lin): return lin @ np.array([.2126, .7152, .0722])

def _blur1(a, sigma, axis):
    r = max(1, int(3 * sigma + .5)); x = np.arange(-r, r + 1); k = np.exp(-x * x / (2 * sigma * sigma)); k /= k.sum()
    n = a.shape[axis] + 2 * r; f = np.fft.rfft(a, n, axis=axis); g = np.fft.rfft(k, n)
    shape = [1] * a.ndim; shape[axis] = -1
    out = np.fft.irfft(f * g.reshape(shape), n, axis=axis)
    return np.take(out, np.arange(r, r + a.shape[axis]), axis=axis)
def blur(a, sigma, mask=None):
    """Gaussian blur that never lets anything outside the mask in."""
    if mask is None: mask = np.ones(a.shape[:2])
    m = mask.astype(np.float64); w = _blur1(_blur1(m, sigma, 0), sigma, 1)
    q = m if a.ndim == 2 else m[..., None]; w2 = w if a.ndim == 2 else w[..., None]
    return _blur1(_blur1(a * q, sigma, 0), sigma, 1) / np.maximum(w2, 1e-3)
def grow(m, n):
    m = m.copy()
    for i in range(n):
        g = m.copy(); g[1:] |= m[:-1]; g[:-1] |= m[1:]; g[:, 1:] |= m[:, :-1]; g[:, :-1] |= m[:, 1:]
        if i % 2: g[1:, 1:] |= m[:-1, :-1]; g[:-1, :-1] |= m[1:, 1:]; g[1:, :-1] |= m[:-1, 1:]; g[:-1, 1:] |= m[1:, :-1]
        m = g
    return m
def pieces(m):
    """Sizes of 4-connected pieces (runs joined with union-find)."""
    parent = []; size = []
    def find(i):
        while parent[i] != i: parent[i] = parent[parent[i]]; i = parent[i]
        return i
    last = []
    for row in m:
        d = np.diff(np.concatenate(([0], row.astype(np.int8), [0]))); now = []
        j = 0
        for a, b in zip(np.flatnonzero(d == 1), np.flatnonzero(d == -1)):
            k = len(parent); parent.append(k); size.append(int(b - a))
            while j < len(last) and last[j][1] <= a: j += 1
            t = j
            while t < len(last) and last[t][0] < b:
                p, q = find(k), find(last[t][2])
                if p != q: parent[p] = q; size[q] += size[p]
                t += 1
            now.append((a, b, k))
        last = now
    return np.array(sorted((size[i] for i in range(len(parent)) if parent[i] == i), reverse=True), float)

class Sky:
    """One picture with its sky region at a common angular resolution (pixels per degree near the middle)."""
    def __init__(self, path, region=None, ppd=15, crop=None):
        im = Image.open(path); self.jpeg = im.format == "JPEG"; im = im.convert("RGB")
        g = dict(region or {})
        if crop or g.get("crop"): im = im.crop(tuple(crop or g["crop"]))
        W, H = im.size; self.raw = np.asarray(im); self.region = g
        self.vfov = g.get("vfov", 50); self.guess = g.get("guess", True)
        f = H / 2 / math.tan(self.vfov / 2 * R)
        hy = g.get("horizon", .8) * H; self.pitch = math.atan((hy - H / 2) / f); self.roll = g.get("roll", 0) * R
        m = Image.new("L", (W, H), 0 if g.get("sky") else 255); d = ImageDraw.Draw(m)
        for p in g.get("sky", []): d.polygon([(x * W, y * H) for x, y in p], fill=255)
        for p in g.get("not", []): d.polygon([(x * W, y * H) for x, y in p], fill=0)
        self.raw_mask = np.asarray(m) > 128
        self.native = f * R; k = min(1, ppd / self.native); w, h = max(8, round(W * k)), max(8, round(H * k))
        self.ppd = self.native * k
        lin = linear(self.raw / 255.); self.lin = np.stack([np.asarray(Image.fromarray(lin[..., c]).resize((w, h), Image.BOX)) for c in range(3)], -1)
        self.mask = np.asarray(m.resize((w, h), Image.BOX)) > 250
        self.lab = oklab(self.lin); self.L = self.lab[..., 0]; self.Y = luminance(self.lin)
        self.C = np.hypot(self.lab[..., 1], self.lab[..., 2]); self.H = np.degrees(np.arctan2(self.lab[..., 2], self.lab[..., 1])) % 360
        dark = g.get("dark")
        if dark is not None: self.mask &= ~grow((blur(self.L, 1) < dark) & (blur(self.C, 1) < .06), 3)
        y, x = np.mgrid[0:h, 0:w]; F = f * k; X = (x + .5 - w / 2) / F; V = -(y + .5 - h / 2) / F
        c, s = math.cos(self.roll), math.sin(self.roll); X, V = X * c - V * s, X * s + V * c
        n = np.sqrt(1 + X * X + V * V); cp, sp = math.cos(self.pitch), math.sin(self.pitch)
        up = (V * cp + sp) / n; fw = (cp - V * sp) / n
        self.el = np.degrees(np.arcsin(up)); self.az = np.degrees(np.arctan2(X / n, fw)); self.mask &= self.el > .3
        self.shape = (h, w)

def region(name, file=None):
    with open(file or os.path.join(HERE, "regions.json")) as f: return json.load(f)[name]
