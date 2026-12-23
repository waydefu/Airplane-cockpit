# SPDX-License-Identifier: GPL-2.0-only
"""What colours can a real evening give? Sunlight through a round atmosphere (molecules, ozone, haze) onto a white cloud.

Own work from textbook physics: Rayleigh depth .00864 l^-(3.916+.074l+.05/l) (Froehlich and Shaw), ozone 300 DU with the
Chappuis band drawn as two bells, haze with Angstrom exponent 1.3, sun as a 5778 K radiator, eye curves as the sums of
bells of Wyman, Sloan and Shirley 2013. Refraction is left out: the numbers belong to the TRUE elevation, so the picture is
about half a degree too red. The light of the sky on the cloud is a share `sky` of blue-ish light; that share is a choice.
  python3 light.py            table      python3 light.py --json"""
import json, math, sys
import numpy as np
from skylib import oklab, luminance, encode
l = np.arange(.39, .721, .005); RE = 6371.
def bell(x, m, a, b): return np.exp(-.5 * ((x - m) / np.where(x < m, a, b)) ** 2)
n = l * 1000
X = 1.056 * bell(n, 599.8, 37.9, 31.) + .362 * bell(n, 442., 16., 26.7) - .065 * bell(n, 501.1, 20.4, 26.2)
Yb = .821 * bell(n, 568.8, 46.9, 40.5) + .286 * bell(n, 530.9, 16.3, 31.1)
Z = 1.217 * bell(n, 437., 11.8, 36.) + .681 * bell(n, 459., 26., 13.8)
M = np.array([[3.2406, -1.5372, -.4986], [-.9689, 1.8758, .0415], [.0557, -.2040, 1.0570]])
sun = 1 / (l ** 5 * (np.exp(14387.77 / (l * 5778)) - 1)); sun /= sun.max()
ray = .00864 * l ** -(3.916 + .074 * l + .05 / l); oz = .3 * 2.687e19 * 1e-21 * (4.8 * bell(n, 602., 42., 45.) + 1.2 * bell(n, 575., 12., 10.))
def rgb(s):
    v = np.array([(s * X).sum(), (s * Yb).sum(), (s * Z).sum()]); return M @ v
WHITE = rgb(sun * np.exp(-1.15 * (ray + oz + .1 * (l / .55) ** -1.3)))      # the camera is set for high sun
def path(el, h):
    """Air, ozone and haze columns from height h (km) to space along elevation el, in units of the vertical column from sea level."""
    t = np.linspace(0, 1, 6001) ** 2 * 1500; ds = np.diff(t); t = (t[1:] + t[:-1]) / 2
    r = np.sqrt((RE + h) ** 2 + t * t + 2 * (RE + h) * t * math.sin(math.radians(el))); z = r - RE
    if z.min() < 0: return None
    return (np.exp(-z / 8) * ds).sum() / 8, (np.clip(1 - np.abs(z - 25) / 15, 0, None) * ds).sum() / 15, (np.exp(-z / 1.5) * ds).sum() / 1.5
def cloud(el, h=3., haze=.15, sky=0.):
    p = path(el, h)
    if p is None: return None
    direct = rgb(sun * np.exp(-(ray * p[0] + oz * p[1] + haze * (l / .55) ** -1.3 * p[2]))) / WHITE
    y = max(luminance(direct), 1e-9); blue = np.array([.62, .92, 1.75]); blue /= luminance(blue)
    return direct / y * (1 - sky) + blue * sky, y
def zenith(el, view=90., haze=.1):
    """Sky colour at elevation `view` on the sunset side, sun at `el`: light bent once by the air, nothing bent twice."""
    v = math.radians(view); t = np.arange(0, 90 / max(math.sin(v), .15), 1.) + .5; dt = 1.; s = 0; back = np.zeros_like(l)
    for d in t:
        x, y = d * math.cos(v), RE + d * math.sin(v); r = math.hypot(x, y); h = r - RE; n = math.exp(-h / 8); back = back + ray * n * dt / 8 + oz * max(0, 1 - abs(h - 25) / 15) * dt / 15 + haze * (l / .55) ** -1.3 * math.exp(-h / 1.5) * dt / 1.5
        p = path(el + math.degrees(math.atan2(x, y)), h)
        if p is not None: s = s + sun * ray * n * np.exp(-(ray * p[0] + oz * p[1] + haze * (l / .55) ** -1.3 * p[2]) - back)
    return rgb(s) / WHITE
def look(c, L=.7):
    """Bring to the lightness a camera would give; returns OKLab chroma and hue, and whether sRGB can hold it."""
    a, b = .001, 100.
    for _ in range(50):
        m = math.sqrt(a * b)
        if oklab(np.maximum(c, 0) * m)[0] < L: a = m
        else: b = m
    q = c * m; lab = oklab(np.maximum(q, 0)); return math.hypot(lab[1], lab[2]), math.degrees(math.atan2(lab[2], lab[1])) % 360, q
if __name__ == "__main__":
    out = []
    print("elevation  haze  brightness of direct light  | chroma/hue at lightness .7 for skylight share 0 / .15 / .3 / .5   and sRGB at .15")
    for haze in (.08, .15, .3):
        for el in (20, 10, 5, 3, 2, 1, 0, -.5, -1, -1.5):
            r = cloud(el, 3., haze)
            if r is None or r[1] < 2e-5: print(f"{el:6}  {haze:5}  no direct light left"); continue
            t = [look(cloud(el, 3., haze, s)[0]) for s in (0, .15, .3, .5)]; q = encode(np.clip(t[1][2], 0, 1)) * 255
            print(f"{el:6}  {haze:5}  {r[1]:9.4f}   | " + "  ".join(f"{c:.3f}/{h:3.0f}{'*' if x.min() < 0 or x.max() > 1 else ' '}" for c, h, x in t) + "  " + " ".join(f"{v:3.0f}" for v in q))
            out.append(dict(el=el, haze=haze, direct=float(r[1]), chroma=[x[0] for x in t], hue=[x[1] for x in t]))
    print("* outside sRGB: a screen has to give up some colour there")
    print("\nclear sky, sun set: chroma/hue at lightness .45 straight up, 30, 10 and 4 degrees above the sunset (once-bent light only: real sky a little paler)")
    for el in (5, 0, -2, -4, -6): print(f"{el:4}  " + "  ".join("{:.3f}/{:3.0f}{}".format(*look(q, .45)[:2], "*" if look(q, .45)[2].min() < 0 else " ") for q in (zenith(el, v) for v in (90, 30, 10, 4))))
    if "--json" in sys.argv: print(json.dumps(out))
