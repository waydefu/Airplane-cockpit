f=tests/zz-quick.mjs
python3 - <<'P'
t=open('tests/browser-sound.mjs').read()
a=t.index("  // ---- preparing: no stutter");b=t.index("  // ---- a real take-off");c=t.index("  // ---- a door, and the six views ----")
open('tests/zz-quick.mjs','w').write(t[:a]+t[b:c]+"\n}finally{await browser.close();}\n")
P
SMOKE_URL=http://127.0.0.1:8123/ SMOKE_CHANNEL= node $f; rm $f
