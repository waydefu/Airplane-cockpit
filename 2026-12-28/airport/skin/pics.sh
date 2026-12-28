cd WORK/round1/airport/skin2; T="timeout 900 python3 WORK/gx/scripts/dev/browser-turn.py node -r ./kept.cjs"
for x in "8205 pm" "8203 pn"; do set -- $x; $T sk.mjs $1 high $2 pics.json; $T sk-oc.mjs $1 high $2-oc pics-oc.json; $T sk.mjs $1 medium $2-med pics-oc.json; done > pics.log 2>&1; echo exit >> pics.log
