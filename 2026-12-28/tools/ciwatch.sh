# usage: ciwatch.sh <sha>: waits for the browser run, re-runs once if every failure is the outside host
S=WORK; # a folder of your own R=repos/waydefu/airplane-cockpit; H=$1
RUN=$(gh api "$R/actions/runs?head_sha=$(gh api $R/commits/$H -q .sha)&per_page=50" -q '[.workflow_runs[]|select(.path|endswith("browser-smoke.yml"))][0].id'); echo "run $RUN"
w(){ for i in $(seq 1 260); do s=$(gh api $R/actions/runs/$RUN -q '[.status,.conclusion,.run_attempt]|@tsv'); case "$s" in completed*) break;; esac; sleep 25; done; echo "$s"; }
show(){ gh api "$R/commits/$H/check-runs?per_page=100" -q '.check_runs[]|select(.conclusion!="success")|[.conclusion//.status,.name,.id]|@tsv' | tee $S/f$H.txt; }
w; show; [ -s $S/f$H.txt ] || exit 0
other=0; for i in $(grep -v browser-gate $S/f$H.txt | cut -f3); do gh api $R/actions/jobs/$i/logs > $S/j$H.log; if grep -qE 'GLB viewer: error 網路連線中斷（(three|KTX2|GLTF|zstddec|ktx-parse|meshopt|Buffer|Skeleton|Worker|Color|Orbit|basis)' $S/j$H.log; then echo "$i cdn"; else other=1; echo "$i OTHER"; cut -c12-400 $S/j$H.log | grep -E 'Error|Timeout|canceled|at .*tests/' | head -8; fi; done
[ $other = 0 ] && gh api -X POST $R/actions/runs/$RUN/rerun-failed-jobs && sleep 40 && w && show
