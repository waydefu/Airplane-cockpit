# SPDX-License-Identifier: GPL-2.0-only
"""Points for the part of the scoring sheet that can be measured (TARGET.md). The rest is for the eye.

  python3 judge.py broken|burning|bluehour PICTURE [--region NAME] [--cloud MASK.png]
  python3 judge.py --check            the owner's pictures must pass, our present sky must not

Limits come from the smallest and largest values of the pictures sent by the owner (day: 1, 2; burning: 4 to 7; blue hour: 3 alone,
so weak), colours of the evening from light.py. (zero, full, full, zero): 10 points between the inner two, falling to 0 at the outer.
Several values in one criterion: the lowest one counts, so a good average cannot hide a fault."""
import argparse, json, math, os, sys
from skylib import Sky, region, HERE
from measure import measure
INF = 1e9
def pts(v, z0, a, b, z1): return 10. if a <= v <= b else max(0., 10 * ((v - z0) / (a - z0) if v < a else (z1 - v) / (z1 - b)))
CLEAN = [("repeat", lambda m: m["repeat"]["peak"] if isinstance(m["repeat"], dict) else None, (-2, -1, .36, .65)), ("lined_up", lambda m: m["steps"]["lined_up"] if isinstance(m["steps"], dict) else None, (-2, -1, .2, .6))]
def stretch(need):
    def f(m):
        # every height that can be seen must be stretched at least as much as in the least stretched photo
        v = [pts(x, 1., need[lo], INF, INF * 2) for lo, _, x, _ in m["stretch_by_elevation"] if lo in need]; top = [x for lo, _, x, _ in m["stretch_by_elevation"] if lo >= 22]
        return (sum(v) / len(v) if v else None), top
    return f
def holes(m, i): return m["holes"]["size_deg_p10_50_90"][i] if "holes" in m else 60.
DAY = {
 "1 cover": [("cover_%", lambda m: m["cover_%"], (45, 76, 93, 100)), ("large holes, deg", lambda m: holes(m, 2), (0, 2, 6, 14))],
 "2 sizes": [("small forms", lambda m: m["small_forms"], (.006, .024, .06, .1)), ("scales", lambda m: m["scales_in_play"], (4, 5.6, INF, INF * 2)), ("slope", lambda m: m["slope"], (-.4, .1, .52, 1.))],
 "3 edges": [("middle width, deg", lambda m: m["edge_width_deg_p10_50_90"][1] if "edge_width_deg_p10_50_90" in m else 9, (0, .15, .48, .9)), ("mix of sharp and soft", lambda m: m.get("edge_mix", 0), (1.4, 3.2, 8, 20))],
 "4 light in the cloud": [("rim to belly", lambda m: m.get("rim_to_belly", 9), (1., 1.2, 2.3, 4.5)), ("bright to dark inside", lambda m: m.get("inner_p90_to_p10", 9), (1.2, 2., 3.4, 8)), ("forms inside", lambda m: m.get("texture_inside", 0), (.005, .022, .055, .1)), ("belly is grey", lambda m: m.get("belly_chroma", 1), (-2, -1, .017, .034))],
 "5 blue from horizon up": [("bluest hole", lambda m: max([r[3] for r in m["background_L_C_hue"]] or [0]), (.025, .05, .1, .15)), ("lightness of the holes", lambda m: sum(r[2] for r in m["background_L_C_hue"]) / max(1, len(m["background_L_C_hue"])), (.3, .46, .6, .75))],
 "6 colours": [("strongest 1 %", lambda m: m["chroma_p50_p95_p99"][2], (0, .04, .11, .16)), ("on the edge of sRGB, %", lambda m: m["gamut_edge_%"], (-2, -1, 1, 10))],
 "7 perspective": [("stretch", stretch({1: 2.9, 4: 1.75, 8: 1.6, 14: 1.3}), None)],
 "8 clean": CLEAN}
BURN = {
 "1 cover": [("lit share, %", lambda m: m["warm_lit_%"], (10, 42, 75, 100))],
 "2 sizes": [("small forms", lambda m: m["small_forms"], (.006, .019, .05, .09)), ("scales", lambda m: m["scales_in_play"], (3.6, 4.9, INF, INF * 2))],
 "4 light in the cloud": [("light to dark (lightness)", lambda m: m["lightness_p5_50_95"][2] - m["lightness_p5_50_95"][0], (.1, .3, .7, .95))],
 "5 gold to violet": [("span of warm hues, deg", lambda m: m["warm_hue_p10_50_90"][2] - m["warm_hue_p10_50_90"][0] if "warm_hue_p10_50_90" in m else 0, (10, 57, 120, 200))],
 "6 colours": [("chroma of the lit parts", lambda m: m["warm_chroma_p50_p95"][0] if "warm_chroma_p50_p95" in m else 0, (.045, .095, .15, .19)), ("strongest 1 %", lambda m: m["chroma_p50_p95_p99"][2], (0, .09, .185, .23)), ("on the edge of sRGB, %", lambda m: m["gamut_edge_%"], (-2, -1, 2, 12))],
 "7 perspective": [("stretch", stretch({1: 3.4, 4: 2.3, 8: 1.8, 14: 1.6}), None)],
 "8 clean": CLEAN}
BLUE = {
 "1 cover": [("blue and violet, %", lambda m: m["blue_violet_%"], (35, 70, 100, 101)), ("warm strip, %", lambda m: m["warm_lit_%"], (0, 1, 12, 30))],
 "5 blue from horizon up": [("way of the colour", lambda m: m["colour_way"], (.1, .33, 1, 2))],
 "6 colours": [("chroma, middle", lambda m: m["chroma_p50_p95_p99"][0], (.035, .065, .115, .165)), ("on the edge of sRGB, %", lambda m: m["gamut_edge_%"], (-2, -1, 2, 12))],
 "7 perspective": [("stretch", stretch({1: 3.4, 4: 2.3, 8: 1.8}), None)], "8 clean": CLEAN}
KIND = dict(broken=(DAY, 10, False), burning=(BURN, 6.5, True), bluehour=(BLUE, 6.5, True))
def judge(kind, file, reg, cloud=None):
    sheet, ppd, ev = KIND[kind]; s = Sky(file, reg, ppd); m = measure(s, ev, cloud); out = {}
    for name, parts in sheet.items():
        got = []
        for what, f, lim in parts:
            v = f(m)
            if lim is None:
                v, top = v
                if v is not None: got.append((v, f"{what} {[x[2] for x in m['stretch_by_elevation']]}"))
                if top: got.append((pts(top[0], .5, .8, 1.75, 3), f"near the top {top[0]}"))
            elif v is not None: got.append((pts(v, *lim), f"{what} {v:.3g}"))
        if got: q = min(got); out[name] = (round(q[0], 1), q[1])
    return out, s
def tell(name, kind, out, s):
    low = [k for k, v in out.items() if v[0] < 7]; print(f"== {name} as {kind}: {'measured part passes' if not low else 'does NOT pass: ' + ', '.join(low)}" + ("" if s.native >= KIND[kind][1] * .97 else "   (picture less sharp than the yardstick)"))
    for k, v in out.items(): print(f"   {v[0]:4}  {k:24} {v[1]}")
    return not low
if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); p.add_argument("kind", nargs="?"); p.add_argument("picture", nargs="?"); p.add_argument("--region"); p.add_argument("--cloud"); p.add_argument("--check", action="store_true"); a = p.parse_args()
    if a.check:
        for n, g in json.load(open(os.path.join(HERE, "regions.json"))).items():
            if g.get("kind"): tell(n, g["kind"], *judge(g["kind"], g["file"], g))
        sys.exit()
    g = region(a.region) if a.region else {}; sys.exit(0 if tell(a.picture or a.region, a.kind, *judge(a.kind, a.picture or g["file"], g, a.cloud)) else 1)
