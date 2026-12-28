while pgrep -f "go.sh 8202 f1" >/dev/null; do sleep 1; done
bash go.sh 8202 f1 seq.json
for x in "8201 olds" "8202 news"; do set -- $x
 SET=0,0 bash go.sh $1 $2-f0 flap2.json; SET=40,0 bash go.sh $1 $2-f40 flap2.json; SET=0,0 bash go.sh $1 $2-c0 cargo2.json; SET=0,0.5 bash go.sh $1 $2-c50 cargo2.json; done; echo done > parts2.done
