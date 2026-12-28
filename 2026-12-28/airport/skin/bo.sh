# bo.sh LAYOUT TAG TEST [fonts]
cd WORK/gx; export NODE_OPTIONS="-r WORK/round1/airport/grass/kept.cjs" SMOKE_CHANNEL=chromium SMOKE_LAYOUT=$1 SMOKE_URL=http://127.0.0.1:8203/; [ $1 = all ] && unset SMOKE_LAYOUT
[ -n "$4" ] && export FONTCONFIG_FILE=WORK/round1/airport/skin2/fonts.conf
timeout 1700 python3 scripts/dev/browser-turn.py node tests/$3.mjs > WORK/round1/airport/skin2/bo-$2.log 2>&1; echo "exit $?" >> WORK/round1/airport/skin2/bo-$2.log
