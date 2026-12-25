cd REPO; S=SCRATCH; export SMOKE_URL=http://127.0.0.1:8131/ SMOKE_CHANNEL=
one(){ n=$1;shift; t0=$SECONDS; env "$@" timeout 900 node tests/browser-${n%%:*}.mjs > $S/bt/$n.txt 2>&1; echo "$n $* exit $? $((SECONDS-t0))s"; }
export -f one; export S
printf '%s\n' "outside:phone SMOKE_LAYOUT=phone" "outside:slow SMOKE_LAYOUT=phone SMOKE_FRAME_MS=250" "outside:desktop SMOKE_LAYOUT=desktop" "screens:phone SMOKE_LAYOUT=phone" "keep:phone SMOKE_LAYOUT=phone" "story:phone SMOKE_LAYOUT=phone" "lean:phone SMOKE_LAYOUT=phone" "land:x A=1" | xargs -P 3 -I{} bash -c 'one {}'
