export NODE_OPTIONS="-r WORK/round1/airport/grass/kept.cjs" SMOKE_CHANNEL=chromium SMOKE_LAYOUT=phone
cd WORK/round1/airport/skin2/prev; SMOKE_URL=http://127.0.0.1:8204/ timeout 1500 python3 scripts/dev/browser-turn.py node tests/browser-outside.mjs > WORK/round1/airport/skin2/outside-prev.log 2>&1; echo "exit $?" >> WORK/round1/airport/skin2/outside-prev.log
cd WORK/gx; SMOKE_URL=http://127.0.0.1:8203/ timeout 1500 python3 scripts/dev/browser-turn.py node tests/browser-outside.mjs > WORK/round1/airport/skin2/outside2.log 2>&1; echo "exit $?" >> WORK/round1/airport/skin2/outside2.log
