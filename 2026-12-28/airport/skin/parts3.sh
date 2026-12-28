export ALT=$PWD/grid.js
for x in "8201 gridold" "8202 gridnew"; do set -- $x
 SET=0,0 bash go.sh $1 $2-c0 cargo2.json; SET=0,0.5 bash go.sh $1 $2-c50 cargo2.json; SET=0,0 bash go.sh $1 $2-f0 flaps.json; SET=40,0 bash go.sh $1 $2-f40 flaps.json; done
unset ALT; bash run-cost.sh
