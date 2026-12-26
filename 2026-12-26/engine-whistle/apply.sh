cd "$(dirname "$0")/.."; python3 bin/solve.py > sol.txt; sed -n '1p;4p' sol.txt; cd ../tips; python3 - <<'P'
import re
t=open('../ref/sol.txt').read().split('\n')[2];f={k:float(v) for k,v in re.findall(r"'(\w+)': np.float64\(([\d.]+)\)",t)}
p='src/audio-items.mjs';s=open(p).read()
for n,k in f.items():
    m=re.search(r'both\("'+n+r'","\w+",\{sample:"\w+",gain:([\d.]+)',s);v=float(m[1])*k;s=s[:m.start(1)]+f'{v:.3f}'.lstrip('0').rstrip('0')+s[m.end(1):];print(n,m[1],round(v,3),end='; ')
open(p,'w').write(s)
P
