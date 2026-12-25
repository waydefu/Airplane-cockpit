# bt.sh name layout shard parts test
S=SCRATCH; IFS='|' read n l s p t <<< "$1"
mkdir -p $S/bt/$n; cd REPO; export SMOKE_URL=http://127.0.0.1:8123/ SMOKE_CHANNEL= SMOKE_LAYOUT=$l SMOKE_SHARD=${s:-1/1}; [ -n "$p" ] && export SMOKE_PARTS="$p"
b=$(date +%s); timeout 900 node tests/$t.mjs > $S/bt/$n.txt 2>&1; r=$?; echo "$r $n $(( $(date +%s)-b ))s" >> $S/bt/result
