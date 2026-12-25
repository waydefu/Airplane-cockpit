cd REPO; S=SCRATCH; export SMOKE_URL=http://127.0.0.1:8131/ SMOKE_CHANNEL=
one(){ t0=$SECONDS; SMOKE_PARTS=$1 timeout 1150 node tests/browser-smoke.mjs > $S/bt/smoke-$1.txt 2>&1; echo "$1 exit $? $((SECONDS-t0))s"; }; export -f one; export S
printf '%s\n' network fallback,desktop,twilight scenery,mobile,landscape | xargs -P 3 -I{} bash -c 'one {}'
