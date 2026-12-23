# SPDX-License-Identifier: GPL-2.0-only
"""The files of the page from the pictures of make.py and thin.py: python3 web.py FOLDER. Writes FOLDER/sky.json last."""
import sys, os, io, json, hashlib, numpy as np
from PIL import Image
from skies import FIELDS
O = '../out/'; FRONT = 'scud'; HIGH = {'cirrus': 7.8, 'sheet': 2.6} # heights the thin layers are laid out for, km
def avif(im, limit, qs=(62, 56, 50, 45, 40, 35, 30, 26), sub='4:0:0'):
    for q in qs:
        b = io.BytesIO(); im.save(b, 'AVIF', quality=q, speed=5, subsampling=sub, max_threads=2)
        if b.tell() <= limit: break
    print('  quality', q, b.tell(), flush=True); return b.getvalue()
def webp(im, q): b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6); return b.getvalue()
def cached(name, sources, make):
    p = O + 'web/' + name
    if not os.path.exists(p) or any(os.path.getmtime(s) > os.path.getmtime(p) for s in sources): open(p, 'wb').write(make())
    return name
def tile(f):
    a = np.fromfile(O + f'{f}.tile', 'f4').reshape(1024, 1024, 5); o = 1 - a[..., 0]; w = o + 1e-4; mean = lambda v: (v * w).sum() / w.sum()
    below = np.clip((a[..., 1] / mean(a[..., 1])) ** 1.2, 0, 4); above = np.clip((a[..., 2] / mean(a[..., 2])) ** 1.4, 0, 4); top = np.percentile(a[..., 3][o > .5], 98); low = np.percentile(a[..., 3][o > .5], 5)
    h = np.clip((a[..., 3] - low) / (top - low), 0, 1) * np.clip(o * 3, 0, 1); return np.dstack([o, np.sqrt(below / 4), np.sqrt(above / 4), (24 / 255 + h * 231 / 255)]), top / 1000, (top - low) / 1000, float(o.mean())
def main(folder):
    os.makedirs(folder, exist_ok=True); files = {}; out = {}; img = lambda n: Image.open(O + n + '.png').convert('L'); box = lambda im, n: im.resize((n, n), Image.BOX)
    def add(name, wide=None):
        b = open(O + 'web/' + name, 'rb').read(); open(folder + '/' + name, 'wb').write(b); files[name] = dict(bytes=len(b), sha256=hashlib.sha256(b).hexdigest(), **({'width': wide} if wide else {})); return name
    high = {}
    for n in HIGH:
        a = np.load(O + n + '.npy').astype('f4'); high[n] = add(cached(n + '.avif', [O + n + '.npy'], lambda: avif(Image.fromarray((np.sqrt(np.clip(a, 0, 1)) * 255 + .5).astype('u1')), 95000 if n == 'cirrus' else 40000)), a.shape[0])
    n = FRONT + '-t'; front = dict(through=add(cached(n + '-front.avif', [O + n + '.png'], lambda: avif(box(img(n), 1024), 60000)), 1024))
    for r in FIELDS[FRONT]['light']: m = f'{FRONT}-light-{r}'; front[r] = add(cached(m + '-front.avif', [O + m + '.png'], lambda: avif(box(img(m), 768), 26000)), 768)
    for f, F in FIELDS.items():
        if 'only' in F: continue
        d = dict(deck=F['deck'], veil=F['veil'], highDeck=HIGH.get(F['high'], 7.8), high=high.get(F['high'])); mark = [d['high']] if d['high'] else []; print(f, flush=True)
        if 'light' in F:
            n = f + '-t'; s = [O + n + '.png']; wide = F.get('wide', 2048); d['deck'] = round(F['base'] * F['deck'] / F['at'], 3); d['base'] = F['base']
            d['through'] = dict(file=add(cached(n + '.avif', s, lambda: avif(img(n) if wide == 2048 else box(img(n), wide), F.get("limit", 330000))), wide), small=add(cached(n + '-small.webp', s, lambda: webp(box(img(n), 768), 40)), 768)); d['light'] = {}
            for r in F['light']:
                m = f'{f}-light-{r}'; s = [O + m + '.png']; d['light'][r] = dict(file=add(cached(m + '.avif', s, lambda: avif(img(m), 130000)), 1536), small=add(cached(m + '-small.webp', s, lambda: webp(box(img(m), 512), 45)), 512))
            m = f + '-fill'; d['fill'] = add(cached(m + '.webp', [O + m + '.png'], lambda: webp(img(m), 60)), 512); mark += [d['fill'], d['through']['file'], d['through']['small']]
            if F.get('front'): d['front'] = round(FIELDS[FRONT]['deck'] / FIELDS[FRONT]['base'], 3); mark += [front['through'], front['high']]
            a, top, relief, cover = tile(f); near = Image.fromarray((a * 255 + .5).astype('u1'), 'RGBA'); d['slab'] = [F['base'], round(float(top), 2)]; d['relief'] = round(float(relief), 2); d['cover'] = round(cover, 2); d['seen'] = round(float(np.load(O + f + '-small.npz')['seen']), 2)
            d['tile'] = add(cached(f + '-near.avif', [O + f + '.tile'], lambda: avif(near, 260000, (55, 48, 42, 36, 30), '4:2:0')), 1024)
        d['nodes'] = [dict(el=i['el'], file=add(i['file']), **{k: i[k] for k in ('gamma', 'keep', 'film', 'disc', 'ambient', 'sun', 'front') if k in i}) for i in json.load(open(O + f + '-info.json'))]; out[f] = d
        total = sum(files[x]['bytes'] for x in mark) + (max(files[q['file']]['bytes'] + files[q['small']]['bytes'] for q in d['light'].values()) if 'light' in d else 0) + 2 * max(files[i['file']]['bytes'] for i in d['nodes'])
        print(f, 'at most', total, 'bytes for this sky', d.get('slab'), d.get('relief'), flush=True)
    json.dump(dict(generator='scripts/sky', note='天空為電腦繪製，天氣為虛構', front=front, fields=out, files=files), open(folder + '/sky.json', 'w'), ensure_ascii=False, indent=1)
if __name__ == '__main__': main(sys.argv[1])
