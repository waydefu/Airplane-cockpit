f=tests/zz-place.mjs
python3 - <<'P'
import re
t=open('tests/browser-sound.mjs').read()
a=t.index("  // ---- preparing: no stutter");i=t.index('LUFS of the places');b=t.rindex("\n  // ----",0,i);c=t.index("  // ----",i)
open('tests/zz-place.mjs','w').write(t[:a]+t[b:c]+"\n}finally{await browser.close();}\n")
P
SMOKE_URL=http://127.0.0.1:8123/ SMOKE_CHANNEL= node $f 2>&1; rm $f
