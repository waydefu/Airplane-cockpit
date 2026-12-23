# SPDX-License-Identifier: GPL-2.0-only
"""The files of the page from the pictures of make.py: python3 web.py FOLDER [FIELD...]. Writes FOLDER/sky.json last."""
import sys, os, io, json, gzip, hashlib, numpy as np
from PIL import Image
from skies import FIELDS
O = '../out/'
def avif(im, limit, qs=(62, 56, 50, 45, 40, 35, 30), sub='4:0:0'):
    for q in qs:
        b = io.BytesIO(); im.save(b, 'AVIF', quality=q, speed=5, subsampling=sub, max_threads=2)
        if b.tell() <= limit: break
    print('  quality', q, b.tell(), flush=True); return b.getvalue()
def webp(im, q): b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6); return b.getvalue()
SMALL = {'t': ((1536, 384), 40), 'light': ((1024, 256), 45)}
def cached(name, sources, make):
    p = O + 'web/' + name
    if not os.path.exists(p) or any(os.path.getmtime(s) > os.path.getmtime(p) for s in sources): open(p, 'wb').write(make())
    return name
def tile(f):
    a = np.fromfile(O + f'{f}.tile', 'f4').reshape(1024, 1024, 5); o = 1 - a[..., 0]; w = o + 1e-4; mean = lambda v: (v * w).sum() / w.sum()
    below = np.clip((a[..., 1] / mean(a[..., 1])) ** 1.2, 0, 4); above = np.clip((a[..., 2] / mean(a[..., 2])) ** 1.4, 0, 4); base, top = np.percentile(a[..., 4][o > .5], 5), np.percentile(a[..., 3][o > .5], 98); low = np.percentile(a[..., 3][o > .5], 5)
    h = np.clip((a[..., 3] - low) / (top - low), 0, 1) * np.clip(o * 3, 0, 1)
    return np.dstack([o, np.sqrt(below / 4), np.sqrt(above / 4), (24 / 255 + h * 231 / 255)]), base / 1000, top / 1000, (top - low) / 1000, float(o.mean())
def main(folder, fields):
    os.makedirs(folder, exist_ok=True); files = {}; out = {}; img = lambda n: Image.open(O + n + '.png').convert('L')
    def add(name, wide=None):
        b = open(O + 'web/' + name, 'rb').read(); open(folder + '/' + name, 'wb').write(b); files[name] = dict(bytes=len(b), sha256=hashlib.sha256(b).hexdigest(), **({'width': wide} if wide else {})); return name
    high = add(cached('high.avif', [O + 'high.png'], lambda: avif(img('high'), 80000)), 2048)
    for f in fields:
        F = FIELDS[f]; n = f + '-t'; s = [O + n + '.png']; print(f, flush=True)
        d = dict(deck=F['deck'], veil=F['veil'], split=F['split'], through=dict(file=add(cached(n + '.avif', s, lambda: avif(img(n), 330000)), 4096), small=add(cached(n + '-small.webp', s, lambda: webp(img(n).resize(SMALL['t'][0], Image.BOX), SMALL['t'][1])), 1536)), light={})
        for r in F['light']:
            m = f'{f}-light-{r}'; s = [O + m + '.png']; d['light'][r] = dict(file=add(cached(m + '.avif', s, lambda: avif(img(m), 130000)), 3072), small=add(cached(m + '-small.webp', s, lambda: webp(img(m).resize(SMALL['light'][0], Image.BOX), SMALL['light'][1])), 1024))
        m = f + '-fill'; d['fill'] = add(cached(m + '.webp', [O + m + '.png'], lambda: webp(img(m), 60)), 1024)
        if os.path.exists(O + f + '.tile'):
            a, base, top, relief, cover = tile(f); near = Image.fromarray((a * 255 + .5).astype('u1'), 'RGBA'); near.save(O + f + '-near.png'); d['slab'] = [round(float(base), 2), round(float(top), 2)]; d['relief'] = round(float(relief), 2); d['cover'] = round(cover, 2)
            d['tile'] = add(cached(f + '-near.avif', [O + f + '.tile'], lambda: avif(near, 260000, (55, 48, 42, 36, 30), '4:2:0')), 1024)
        else: d['slab'] = [round(F['deck'] - .3, 2), round(F['deck'] + .5, 2)]; d['relief'] = .3; d['cover'] = .5; print('  no pieces for flights yet')
        d['nodes'] = [dict(el=i['el'], file=add(i['file']), **{k: i[k] for k in ('gamma', 'keep', 'film', 'disc', 'ambient', 'sun')}) for i in json.load(open(O + f + '-info.json'))]
        out[f] = d
        total = sum(files[x]['bytes'] for x in (d['through']['file'], d['through']['small'], d['fill'], high)) + max(files[q[k]]['bytes'] for q in d['light'].values() for k in ['file']) + max(files[q['small']]['bytes'] for q in d['light'].values()) + 2 * max(files[i['file']]['bytes'] for i in d['nodes'])
        print(f, 'at most', total, 'bytes for this sky', d.get('slab'), d.get('relief'), flush=True)
    json.dump(dict(generator='scripts/sky', note='天空為電腦繪製，天氣為虛構', high=high, fields=out, files=files), open(folder + '/sky.json', 'w'), ensure_ascii=False, indent=1)
if __name__ == '__main__': main(sys.argv[1], sys.argv[2:] or list(FIELDS))
