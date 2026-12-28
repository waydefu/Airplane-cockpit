cd WORK/round1/airport/skin2
for x in "8201 old" "8202 new"; do set -- $x
 SET=0,0 bash go.sh $1 $2-f0 flaps.json; SET=40,0 bash go.sh $1 $2-f40 flaps.json; SET=0,0 bash go.sh $1 $2-c0 cargo.json; SET=0,0.5 bash go.sh $1 $2-c50 cargo.json; done; echo done > parts.done
