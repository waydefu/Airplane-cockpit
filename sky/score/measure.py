# SPDX-License-Identifier: GPL-2.0-only
"""Measure a picture of a sky. Everything is taken at one common sharpness (pixels per degree) so that a small photo and a
large screen shot can be compared.

  python3 measure.py PICTURE [--region NAME] [--regions FILE] [--ppd 15] [--day|--evening] [--cloud MASK.png] [--json OUT] [--show OUT.png]
  python3 measure.py --all            every picture named in regions.json, one table (add --ppd 6.5 for the small photos)
  python3 measure.py --turn A B --vfov V --a YAW,PITCH --b YAW,PITCH [--region NAME]
                                      the same moment, head turned: what is left after turning B back is swimming
  python3 measure.py --tile MAP.png   a cloud map that repeats: seam and repeats inside it

A region: {"file","sky":[polygons 0..1],"not":[polygons],"horizon":row 0..1,"vfov":degrees,"roll":degrees,"guess":true if vfov is a guess,
"dark":lightness below which things are trees, not sky}. Give --cloud when the renderer can write its own cloud mask (white = cloud):
the colour split is only a stand-in, and fails when the shaded clouds have the colour of the sky."""
import argparse, json, math, os, sys
import numpy as np
from PIL import Image
from skylib import *

def pct(v, *q): return [float(x) for x in np.percentile(v, q)] if v.size > 20 else [float("nan")] * len(q)
def rnd(x, n=3): return round(float(x), n)

def cool(s): return -.45 * s.lab[..., 1] - .89 * s.lab[..., 2]      # towards blue to teal (hue 243)
def split(s, cloud=None):
    """Blue holes by colour: Otsu on blueness, kept inside the range in which both photos of the owner split well."""
    if cloud:
        c = Image.open(cloud).convert("L").resize(s.shape[::-1], Image.BOX); return (np.asarray(c) > 127) & s.mask, None
    b = cool(s); v = b[s.mask]; h, e = np.histogram(v, 200); m = (e[1:] + e[:-1]) / 2
    w = np.cumsum(h); c = np.cumsum(h * m); T = c[-1] / w[-1]
    q = (T * w - c) ** 2 / np.maximum(w * (w[-1] - w), 1); t = float(np.clip(m[np.argmax(q)], .028, .055))
    return s.mask & (blur(b, .7, s.mask) < t), t

def scales(s, mask, field):
    """Strength (rms of lightness) in octaves of size; size = 2.35 sigma of the blur, degrees."""
    out = []; last = blur(field, .6, mask); sg = .6; full = min(s.shape)
    while sg * 2 * 2.35 < full * .8:
        nxt = blur(field, sg * 2, mask); d = last - nxt; out.append((sg * math.sqrt(2) * 2.35 / s.ppd, float(np.sqrt((d[mask] ** 2).mean())))); last = nxt; sg *= 2
    return out

def edges(s, cloud):
    """10 to 90 % width of the change from hole to cloud, degrees, along the steepest direction."""
    f = blur(cool(s) - .5 * s.L, .5, s.mask); gy, gx = np.gradient(blur(f, .8, s.mask)); h, w = s.shape
    b = np.zeros(s.shape, bool); b[1:-1, 1:-1] = cloud[1:-1, 1:-1] & ~(cloud[2:, 1:-1] & cloud[:-2, 1:-1] & cloud[1:-1, 2:] & cloud[1:-1, :-2])
    b &= ~grow(~s.mask, 3); y, x = np.nonzero(b)
    if len(y) < 40: return None
    pick = np.random.default_rng(1).permutation(len(y))[:4000]; y, x = y[pick], x[pick]
    g = np.hypot(gx[y, x], gy[y, x]) + 1e-9; ux, uy = gx[y, x] / g, gy[y, x] / g; N = int(2 * s.ppd); t = np.arange(-N, N + .25, .5)
    px = np.clip(x[:, None] + ux[:, None] * t, 0, w - 1.001); py = np.clip(y[:, None] + uy[:, None] * t, 0, h - 1.001)
    x0, y0 = px.astype(int), py.astype(int); fx, fy = px - x0, py - y0
    p = (f[y0, x0] * (1 - fx) + f[y0, x0 + 1] * fx) * (1 - fy) + (f[y0 + 1, x0] * (1 - fx) + f[y0 + 1, x0 + 1] * fx) * fy
    out = []; mid = len(t) // 2
    for r in p:
        hi = mid
        while hi + 2 < len(r) and max(r[hi + 1], r[hi + 2]) > r[hi] + 5e-4: hi += 1
        lo = mid
        while lo - 2 >= 0 and min(r[lo - 1], r[lo - 2]) < r[lo] - 5e-4: lo -= 1
        a, z = r[lo], r[hi]
        if z - a < .05 or hi - lo < 1: continue
        k = r[lo:hi + 1]; q = lambda v: np.interp(v, np.maximum.accumulate(k), np.arange(len(k)))
        out.append((q(a + .9 * (z - a)) - q(a + .1 * (z - a))) * .5 / s.ppd)
    return np.array(out)

def measure(s, evening=False, cloud=None):
    o = dict(ppd=rnd(s.ppd, 1), native=rnd(s.native, 1), vfov_is_a_guess=bool(s.guess), sky_pixels=int(s.mask.sum()), top=rnd(s.el[s.mask].max(), 1))
    m = s.mask; L, C, H, Y = s.L, s.C, s.H, s.Y
    # --- colours
    raw = s.raw[s.raw_mask]; lin = linear(raw / 255.)
    o["chroma_p50_p95_p99"] = [rnd(x) for x in pct(C[m], 50, 95, 99)]
    o["gamut_edge_%"] = rnd(100 * ((raw.max(1) > 110) & (lin.min(1) < .02 * lin.max(1))).mean(), 2)
    o["burnt_out_%"] = rnd(100 * (raw.min(1) >= 254).mean(), 2)
    warm = m & (C > .05) & ((H < 110) | (H > 320)); rb = blur(L, .6, m)
    fire = warm & (L > .45); dark = m & (L < .42)
    o["warm_lit_%"], o["dark_%"], o["blue_violet_%"] = (rnd(100 * x[m].mean(), 1) for x in (fire, dark, m & (H > 230) & (H <= 320) & (C > .035)))
    if fire.sum() > 200:
        h = (H[fire] + 180) % 360 - 180; o["warm_hue_p10_50_90"] = [rnd(x, 0) for x in pct(h, 10, 50, 90)]; o["warm_chroma_p50_p95"] = [rnd(x) for x in pct(C[fire], 50, 95)]
    # --- light and form
    o["lightness_p5_50_95"] = [rnd(x) for x in pct(L[m], 5, 50, 95)]
    y5, y95 = pct(Y[m], 5, 95); o["bright_to_dark"] = rnd(y95 / max(y5, 1e-4), 1)
    z = scales(s, m, L); e = np.array([r * r for _, r in z]); a = np.array([d for d, _ in z]); r = np.array([r for _, r in z])
    o["scale_deg_rms"] = [(rnd(d, 2), rnd(v, 4)) for d, v in z]
    small = (a < 1.6); o["small_forms"] = rnd(math.sqrt(e[small].sum()), 4); o["large_forms"] = rnd(math.sqrt(e[~small].sum()), 4)
    p = e / e.sum(); o["scales_in_play"] = rnd(math.exp(-(p * np.log(p + 1e-12)).sum()), 2)
    o["slope"] = rnd(np.polyfit(np.log2(a[a < 6]), np.log2(r[a < 6]), 1)[0], 2)
    # --- stretch towards the horizon: forms lying in a flat sheet get wide and thin there
    bp = blur(L, .10 * s.ppd + .3, m) - blur(L, .45 * s.ppd + .6, m); gy, gx = np.gradient(bp); ok = ~grow(~m, max(2, int(.5 * s.ppd))); out = []
    for lo, hi in ((1, 4), (4, 8), (8, 14), (14, 22), (22, 32), (32, 50)):
        k = ok & (s.el >= lo) & (s.el < hi)
        if k.sum() > 1500: out.append((lo, hi, rnd(math.sqrt((gy[k] ** 2).mean() / max((gx[k] ** 2).mean(), 1e-12)), 2), rnd(float(np.sqrt((bp[k] ** 2).mean())), 4)))
    o["stretch_by_elevation"] = out
    # --- background from horizon up: the calmest, or for day the bluest quarter of each height
    if not evening:
        cl, t = split(s, cloud); o["split_at"] = rnd(t, 3) if t else "given mask"; hole = m & ~cl
        o["cover_%"] = rnd(100 * cl.sum() / m.sum(), 1)
        o["cover_by_elevation"] = [(lo, hi, rnd(100 * cl[k].mean(), 0)) for lo, hi in ((0, 5), (5, 12), (12, 22), (22, 35), (35, 60)) if (k := m & (s.el >= lo) & (s.el < hi)).sum() > 800]
        clean = lambda q: pieces(q)[pieces(q) > .02 * s.ppd ** 2]
        hs, cs = clean(hole), clean(cl); d = lambda v: 2 * np.sqrt(v / math.pi) / s.ppd
        if len(hs) > 3: o["holes"] = dict(count=len(hs), size_deg_p10_50_90=[rnd(x, 2) for x in pct(d(hs), 10, 50, 90)] if len(hs) > 20 else [rnd(x, 2) for x in np.percentile(d(hs), (10, 50, 90))], spread=rnd(np.log2(d(hs)).std(), 2))
        if len(cs): o["largest_cloud_%"] = rnd(100 * cs[0] / max(cl.sum(), 1), 1); o["cloud_pieces"] = len(cs)
        w = edges(s, cl)
        if w is not None and len(w) > 40: q = pct(w, 10, 50, 90); o["edge_width_deg_p10_50_90"] = [rnd(x, 2) for x in q]; o["edge_mix"] = rnd(q[2] / max(q[0], 1e-3), 1)
        n1, n2, n3 = (max(2, int(x * s.ppd)) for x in (.12, .6, 1.2)); g1, g2, g3 = grow(hole, n1), grow(hole, n2), grow(hole, n3); safe = ~grow(~m, 2)
        rim, inner = cl & g2 & ~g1 & safe, cl & ~g3 & safe
        if inner.sum() > 400 and rim.sum() > 200:
            i = blur(L, .6, inner) - blur(L, .5 * s.ppd, inner); o["texture_inside"] = rnd(float(np.sqrt((i[inner] ** 2).mean())), 4)
            o["rim_to_belly"] = rnd(np.percentile(Y[rim], 75) / np.percentile(Y[inner], 15), 2); o["inner_p90_to_p10"] = rnd(np.divide(*pct(Y[inner], 90, 10)), 2)
            o["belly_chroma"] = rnd(np.median(C[inner & (Y <= np.percentile(Y[inner], 25))])); o["cloud_grey_p50"] = rnd(np.median(C[cl]))
        ref = hole
    else: ref = m & (np.abs(L - blur(L, 1.2 * s.ppd, m)) < .035)
    rows = []
    for lo, hi in ((.3, 3), (3, 7), (7, 12), (12, 18), (18, 26), (26, 36), (36, 60)):
        k = ref & (s.el >= lo) & (s.el < hi)
        if k.sum() > 60: A, B = np.median(s.lab[k][:, 1]), np.median(s.lab[k][:, 2]); rows.append((lo, hi, rnd(np.median(L[k]), 2), rnd(math.hypot(A, B)), int(math.degrees(math.atan2(B, A)) % 360)))
    o["background_L_C_hue"] = rows
    if len(rows) > 1:
        q = np.array([[l, c * math.cos(h * R), c * math.sin(h * R)] for _, _, l, c, h in rows]); o["colour_way"] = rnd(np.linalg.norm(np.diff(q, axis=0), axis=1).sum(), 2)
    o["steps"] = bands(s); o["repeat"] = repeat(s); return o

def bands(s):
    """Steps in calm parts: are the jumps of one level lined up over neighbouring columns? 0 = broken up by noise, 1 = a clean step."""
    if s.jpeg: return "not measured: a JPEG has its own steps"
    g = s.raw[..., 1].astype(int); mk = s.raw_mask; d = np.diff(g, axis=0); calm = (np.abs(d) <= 1) & mk[1:] & mk[:-1]
    f = calm.astype(np.float64); r = np.abs(g - blur(g.astype(np.float64), 5, mk))[1:]; calm &= blur((r > 1.1).astype(float), 6) < .03
    if calm.sum() < 4000: return "no calm sky"
    j = d != 0; both = calm[:, 1:] & calm[:, :-1]; p = j[calm].mean()
    if p < .002: return "flat"
    q = (j[:, 1:] & j[:, :-1])[both].mean() / max(j[:, 1:][both].mean(), 1e-9); return dict(calm_share=rnd(calm.mean(), 2), lined_up=rnd((q - p) / (1 - p), 2), pixels_per_step=rnd(1 / p, 1))

def auto(f, m):
    """Autocorrelation of a masked field; values only where a fifth of the field overlaps."""
    n = [2 * x for x in f.shape]; f = (f - f[m].mean()) * m; F = np.fft.rfft2(f, n); a = np.fft.irfft2(F * F.conj(), n)
    G = np.fft.rfft2(m.astype(float), n); w = np.fft.irfft2(G * G.conj(), n); q = np.fft.rfft2(f * f, n); v = np.fft.irfft2(q * G.conj(), n)
    u = np.roll(v[::-1, ::-1], (1, 1), (0, 1)); return np.where(w > .2 * m.sum(), a / np.sqrt(np.maximum(v * u, 1e-9)), 0)
def second_peak(c):
    h, w = c.shape; c = np.fft.fftshift(c); y, x = np.mgrid[-h // 2:h // 2, -w // 2:w // 2]; r = np.hypot(x, y); prof = [c[(r >= k) & (r < k + 1)].mean() for k in range(min(h, w) // 4)]
    z = next((k for k, v in enumerate(prof) if v < .1), len(prof)); c = np.where(r > max(3 * z, 6), c, 0); i = np.unravel_index(np.argmax(c), c.shape); return float(c[i]), (int(x[i]), int(y[i]))
def repeat(s):
    """Lay the sky back on the flat sheet it was projected from, then look for the same forms twice."""
    k = s.mask & (s.el > 9)
    if k.sum() < 4000: return "too little sky"
    t = 1 / np.tan(s.el * R); u, v = t * np.sin(s.az * R), t * np.cos(s.az * R); a = (u[k].min(), u[k].max(), v[k].min(), v[k].max()); st = max(a[1] - a[0], a[3] - a[2]) / 220
    w, h = int((a[1] - a[0]) / st) + 1, int((a[3] - a[2]) / st) + 1; i = ((v[k] - a[2]) / st).astype(int) * w + ((u[k] - a[0]) / st).astype(int)
    n = np.bincount(i, minlength=w * h).reshape(h, w); f = np.bincount(i, s.L[k], w * h).reshape(h, w) / np.maximum(n, 1); m = n > 0; f = f - blur(f, 12, m); p, at = second_peak(auto(f, m))
    return dict(peak=rnd(p, 2), at_sheet_heights=[rnd(x * st, 2) for x in at])

def turn(A, B, vfov, a, b, reg):
    """Turn picture B back to A. Both must show the same moment. The remaining difference in the sky of A, levels of 255."""
    A, B = (np.asarray(Image.open(p).convert("RGB")).astype(np.float64) for p in (A, B)); H, W = A.shape[:2]; f = H / 2 / math.tan(vfov / 2 * R)
    y, x = np.mgrid[0:H, 0:W]; d = np.stack([(x + .5 - W / 2) / f, -(y + .5 - H / 2) / f, np.ones((H, W))], -1)
    def m(yaw, pitch): c, s, p, q = math.cos(yaw * R), math.sin(yaw * R), math.cos(pitch * R), math.sin(pitch * R); return np.array([[c, 0, -s], [-s * q, p, -c * q], [s * p, q, c * p]])  # rows: right, up, ahead
    v = d @ m(*a) @ m(*b).T; z = v[..., 2]; px = v[..., 0] / z * f + W / 2 - .5; py = -v[..., 1] / z * f + H / 2 - .5
    k = (z > .1) & (px > 1) & (py > 1) & (px < W - 2) & (py < H - 2); s = Sky.__new__(Sky)
    if reg:
        from PIL import ImageDraw
        im = Image.new("L", (W, H), 0); dr = ImageDraw.Draw(im)
        for p in reg["sky"]: dr.polygon([(q * W, r * H) for q, r in p], fill=255)
        k &= np.asarray(im) > 128
    px, py = np.where(k, px, 1), np.where(k, py, 1); x0, y0 = px.astype(int), py.astype(int); fx, fy = (px - x0)[..., None], (py - y0)[..., None]
    q = (B[y0, x0] * (1 - fx) + B[y0, x0 + 1] * fx) * (1 - fy) + (B[y0 + 1, x0] * (1 - fx) + B[y0 + 1, x0 + 1] * fx) * fy
    e = np.abs(q - A).max(-1)[k]; return dict(common_pixels=int(k.sum()), p50=rnd(np.percentile(e, 50), 1), p95=rnd(np.percentile(e, 95), 1), p99=rnd(np.percentile(e, 99), 1))

def tile(path):
    g = np.asarray(Image.open(path).convert("L")).astype(np.float64); f = np.fft.rfft2(g - g.mean()); c = np.fft.irfft2(f * f.conj(), g.shape); c /= c[0, 0]
    inner = np.concatenate([np.abs(np.diff(g, axis=0)).ravel(), np.abs(np.diff(g, axis=1)).ravel()]).mean(); return dict(seam_x=rnd(np.abs(g[:, 0] - g[:, -1]).mean() / inner, 2), seam_y=rnd(np.abs(g[0] - g[-1]).mean() / inner, 2), second_peak=rnd(second_peak(c)[0], 2))

def show(s, cl, path):
    a = encode(s.lin).clip(0, 1); a[~s.mask] *= .25
    if cl is not None: k = s.mask & ~cl; a[k] = a[k] * .4 + np.array([.6, 0, .5])
    Image.fromarray((a * 255).astype(np.uint8)).save(path)

if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); A = p.add_argument
    A("picture", nargs="?"); A("--region"); A("--regions"); A("--ppd", type=float, default=15); A("--evening", action="store_true"); A("--day", action="store_true"); A("--cloud"); A("--json"); A("--show"); A("--all", action="store_true")
    A("--turn", nargs=2); A("--vfov", type=float); A("--a"); A("--b"); A("--tile"); v = p.parse_args()
    file = v.regions or os.path.join(HERE, "regions.json"); names = json.load(open(file)) if os.path.exists(file) else {}
    if v.tile: print(json.dumps(tile(v.tile))); sys.exit()
    if v.turn: f = lambda t: [float(x) for x in t.split(",")]; print(json.dumps(turn(*v.turn, v.vfov, f(v.a), f(v.b), names.get(v.region)))); sys.exit()
    jobs = [(n, g.get("file"), g) for n, g in names.items()] if v.all else [(v.region or v.picture, v.picture or names[v.region]["file"], names.get(v.region) or {})]; out = {}
    for n, f, g in jobs:
        s = Sky(f, g, v.ppd); ev = v.evening or (g.get("evening", False) and not v.day); out[n] = measure(s, ev, v.cloud)
        if v.show: show(s, None if ev else split(s, v.cloud)[0], v.show if len(jobs) == 1 else f"{v.show}-{n}.png")
        print(f"== {n}  {'evening' if ev else 'day'}"); [print(f"  {k:26} {x}") for k, x in out[n].items()]
    if v.json: json.dump(out, open(v.json, "w"), indent=1)
