# run.sh <regex> : jobs of the pool, four at a time, results in run.txt
S=SCRATCH; cd REPO; mkdir -p $S/log
export SMOKE_URL=http://127.0.0.1:${PORT:-8123}/ SMOKE_CHANNEL= S SMOKE_FRAME_MS=${MS:-0} T=${PORT:-8123}-${MS:-0}
grep -E "$1" $S/jobs.txt | xargs -P 4 -d '\n' -I{} bash -c 'IFS="|" read n e f <<< "{}"; s=$(date +%s); env $e timeout 400 node ${REPO:-.}/tests/$f.mjs > $S/log/$n-$T.log 2>&1; echo "$n $T exit $? $(( $(date +%s)-s )) s" | tee -a $S/run.txt'
