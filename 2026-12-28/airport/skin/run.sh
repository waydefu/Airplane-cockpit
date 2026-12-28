T="python3 WORK/gbr/scripts/dev/browser-turn.py"
$T node -r ./kept.cjs sk.mjs 8195 high hb-base look.json
$T node -r ./kept.cjs sk.mjs 8194 high hn-new look.json
$T node -r ./kept.cjs sk.mjs 8195 high fb seq.json
$T node -r ./kept.cjs sk.mjs 8194 high fn seq.json
NORIV=1 $T node -r ./kept.cjs sk.mjs 8194 high fx seq.json
