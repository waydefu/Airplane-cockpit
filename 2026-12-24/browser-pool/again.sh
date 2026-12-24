# again.sh FOLDER PORT OUT PARALLEL < jobs
cd "$1"; export SMOKE_URL=http://127.0.0.1:$2/ SMOKE_CHANNEL= O=$3; mkdir -p $O
xargs -P $4 -d '\n' -I{} bash -c 'IFS="|" read n e f <<< "{}"; s=$(date +%s); env $e timeout 600 node tests/$f.mjs > $O/$n.log 2>&1; echo "$n exit $? $(( $(date +%s)-s )) s"'
