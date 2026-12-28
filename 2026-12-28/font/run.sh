# run.sh TREE PORT LOG "test layout parts"…  : one browser at a time through the shared queue
cd $1; port=$2; log=WORK/round1/cockpit/font/$3; shift 3
for line in "$@"; do set -- $line; t0=$(date +%s)
 if SMOKE_URL=http://127.0.0.1:$port/ SMOKE_CHANNEL= SMOKE_LAYOUT=$2 ${3:+env SMOKE_PARTS=$3} timeout 2400 python3 scripts/dev/browser-turn.py node tests/browser-$1.mjs > $log.out 2>&1; then r=PASS; else r="FAIL($?)"; fi
 echo "$r $line $(( $(date +%s)-t0 ))s" >> $log; case $r in FAIL*) tail -40 $log.out | cut -c1-900 >> $log;; esac
done; echo DONE >> $log
